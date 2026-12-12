import assert from 'node:assert/strict';
import test from 'node:test';
import { conversationMessageKind, decideConversationProposal, loadConversationMessages, loadReplyRecipient, mergeConversationMessages } from '../src/lib/conversation-thread.ts';
import { replyLinkFor } from '../src/lib/reply-link.ts';

test('distingue mensajes entrantes y salientes, incluso en registros sin dirección', () => {
  assert.equal(conversationMessageKind({ id: 'in', direction: 'INBOUND', deliveryStatus: 'SENT' }), 'inbound');
  assert.equal(conversationMessageKind({ id: 'out', direction: 'OUTBOUND', senderType: 'CUSTOMER' }), 'outbound');
  assert.equal(conversationMessageKind({ id: 'old-out', deliveryStatus: 'DELIVERED' }), 'outbound');
  assert.equal(conversationMessageKind({ id: 'old-in', deliveryStatus: 'RECEIVED' }), 'inbound');
  assert.equal(conversationMessageKind({ id: 'old-agent', senderType: 'AGENT' }), 'outbound');
  assert.equal(conversationMessageKind({ id: 'old-customer', senderType: 'CUSTOMER' }), 'inbound');
  assert.equal(conversationMessageKind({ id: 'unknown' }), 'unknown');
});

test('mantiene las propuestas y los borradores separados de los envíos registrados', () => {
  assert.equal(conversationMessageKind({ id: 'proposal', direction: 'OUTBOUND', proposalStatus: 'CONFIRMED' }), 'proposal');
  assert.equal(conversationMessageKind({ id: 'draft', direction: 'OUTBOUND', draftBody: 'Hola' }), 'draft');
  assert.equal(conversationMessageKind({ id: 'sent', direction: 'OUTBOUND', body: 'Enviado', draftBody: 'Borrador anterior' }), 'outbound');
});

test('loads the newest messages first and can page backwards using the Twenty cursor', async () => {
  const calls = [];
  const api = {
    async get(path, { query }) {
      calls.push({ path, query });
      return {
        data: { supportMessages: [{ id: 'newest' }] },
        pageInfo: { hasNextPage: true, endCursor: 'next-page' },
      };
    },
  };
  const page = await loadConversationMessages(api, 'case-a');
  assert.deepEqual(page, { records: [{ id: 'newest' }], nextCursor: 'next-page' });
  await loadConversationMessages(api, 'case-a', page.nextCursor);
  assert.equal(calls[0].path, '/rest/supportMessages');
  assert.equal(calls[0].query.filter, 'supportCaseId[eq]:"case-a"');
  assert.match(calls[0].query.order_by, /^occurredAt\[DescNullsLast\]/);
  assert.equal(calls[1].query.starting_after, 'next-page');
});

test('merges overlapping message pages chronologically and keeps the current message state', () => {
  const first = { id: 'first', occurredAt: '2026-11-19T12:00:00Z' };
  const last = { id: 'last', occurredAt: '2026-11-19T13:00:00Z', proposalStatus: 'CONFIRMED' };
  assert.deepEqual(mergeConversationMessages([last], [first, { ...last, proposalStatus: 'PENDING' }]), [first, last]);
});

const identityId = '811d0d5e-d23c-4f25-95cf-fc545087b8d9';
const whatsapp = { id: 'case-a', channel: 'WHATSAPP', externalIdentityId: identityId };

test('no additional recipient requests with a direct recipient or an unsupported channel', async () => {
  const api = { async get() { assert.fail('Unexpected identity request'); } };
  await loadReplyRecipient(api, { ...whatsapp, originPhone: '+34600112233' });
  await loadReplyRecipient(api, { ...whatsapp, channel: 'EMAIL', originEmail: 'contact@example.org' });
  await loadReplyRecipient(api, { ...whatsapp, channel: 'PHONE' });
  await loadReplyRecipient(api, { ...whatsapp, channel: 'OTHER' });
});

test('WhatsApp reads identity and aliases concurrently and waits for both results', async () => {
  const requests = [];
  const api = { get(path, { query }) {
    assert.equal(query.depth, 0);
    return new Promise(resolve => requests.push({ path, query, resolve }));
  } };
  const pending = loadReplyRecipient(api, whatsapp);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].path, '/rest/supportExternalIdentities/' + identityId);
  assert.equal(requests[0].query.fields, 'id,externalUserId');
  assert.equal(requests[1].path, '/rest/supportIdentityAliases');
  assert.equal(requests[1].query.fields, 'aliasType,aliasValue');
  assert.equal(requests[1].query.filter, 'externalIdentityId[eq]:"' + identityId + '"');
  requests[0].resolve({ data: { supportExternalIdentity: { id: identityId, externalUserId: '123456789@lid' } } });
  requests[1].resolve({ data: { supportIdentityAliases: [{ aliasType: 'WHATSAPP_PN', aliasValue: '34600112233@s.whatsapp.net' }] } });
  const { identity, aliases } = await pending;
  assert.equal(replyLinkFor(whatsapp, identity, aliases)?.href, 'https://wa.me/34600112233');
});

test('WhatsApp never falls back to the primary number on partial or forbidden alias reads', async () => {
  for (const forbidden of [false, true]) {
    const api = { async get(path) {
      if (path.endsWith(identityId)) return { data: { supportExternalIdentity: { id: identityId, externalUserId: '34600112233@s.whatsapp.net' } } };
      if (forbidden) throw { status: 403 };
      return { data: { supportIdentityAliases: [], pageInfo: { hasNextPage: true, endCursor: 'more' } } };
    } };
    await assert.rejects(loadReplyRecipient(api, whatsapp), forbidden ? { status: 403 } : /ALIASES_UNAVAILABLE/);
  }
});

test('closing a thread cancels pending message processing even after a late response', async () => {
  const controller = new AbortController();
  const api = { async get(_, { signal }) {
    assert.equal(signal, controller.signal);
    controller.abort();
    return { data: { get supportMessages() { assert.fail('Processed an obsolete response'); } } };
  } };
  await assert.rejects(loadConversationMessages(api, 'case-a', undefined, controller.signal), { name: 'AbortError' });
});

test('reads previously saved HTML bodies and drafts as text with line breaks', async () => {
  const api = { async get() {
    return { data: { supportMessages: [{ id: 'old', body: '<p>Hola<br>Adiós</p>', draftBody: '<div>Un &amp; dos</div>' }] } };
  } };
  const page = await loadConversationMessages(api, 'case-a');
  assert.deepEqual(page.records, [{ id: 'old', body: 'Hola\nAdiós', draftBody: 'Un & dos' }]);
});

test('posts approval with edited text and discards without a message or a callback URL', async () => {
  const calls = [];
  const api = {
    async post(path, body) {
      calls.push({ path, body });
      return { ok: true, messageId: body.messageId, proposalStatus: body.confirmed ? 'CONFIRMED' : 'DISCARDED' };
    },
  };
  assert.equal(await decideConversationProposal(api, 'proposal-a', true, 'Texto revisado'), 'CONFIRMED');
  assert.equal(await decideConversationProposal(api, 'proposal-b', false, 'Texto que se descarta'), 'DISCARDED');
  assert.deepEqual(calls, [
    { path: '/s/omnichannel/v1/proposals/decide', body: { messageId: 'proposal-a', confirmed: true, message: 'Texto revisado' } },
    { path: '/s/omnichannel/v1/proposals/decide', body: { messageId: 'proposal-b', confirmed: false } },
  ]);
});

test('an ambiguous approval response never updates the local sent or approved state', async () => {
  const api = { post: async () => ({ ok: true, messageId: 'other', proposalStatus: 'CONFIRMED' }) };
  await assert.rejects(decideConversationProposal(api, 'proposal', true, 'Respuesta'), /PROPOSAL_RESPONSE_INVALID/);
});
