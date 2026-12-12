import { t } from 'twenty-sdk/front-component';
import { RestApiClientError, type RestApiClient } from 'twenty-client-sdk/rest';
import { readRestCollection } from './rest-collections.ts';
import { sortMessagesChronologically } from './sort-support-messages.ts';
import { storedMessageText } from './message-text.ts';
import { replyLinkFor, type ReplyAlias, type ReplyCase, type ReplyIdentity } from './reply-link.ts';
import { isRecordUuid } from './conversation-inbox.ts';

export { PROPOSAL_BODY_LIMIT } from './proposal-constants.ts';
export type ProposalStatus = 'PENDING' | 'CONFIRMED' | 'DISCARDED';

export type ConversationMessage = {
  id: string;
  body?: string | null;
  draftBody?: string | null;
  occurredAt?: string | null;
  senderType?: string | null;
  direction?: string | null;
  deliveryStatus?: string | null;
  proposalStatus?: ProposalStatus | null;
  replyDecision?: string | null;
  callTranscription?: string | null;
  callRecording?: { primaryLinkUrl?: string | null } | null;
};

export function conversationMessageKind(message: ConversationMessage) {
  if (message.proposalStatus) return 'proposal';
  if (!message.body && message.draftBody) return 'draft';
  if (message.direction === 'INBOUND') return 'inbound';
  if (message.direction === 'OUTBOUND') return 'outbound';
  if (message.deliveryStatus === 'RECEIVED') return 'inbound';
  if (['PENDING', 'SENT', 'DELIVERED', 'FAILED'].includes(message.deliveryStatus ?? '')) return 'outbound';
  if (message.senderType === 'CUSTOMER') return 'inbound';
  if (message.senderType === 'AGENT' || message.senderType === 'BOT') return 'outbound';
  return 'unknown';
}

export async function loadConversationMessages(client: Pick<RestApiClient, 'get'>, caseId: string, cursor?: string, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const response = await client.get('/rest/supportMessages', {
    signal,
    query: {
      filter: 'supportCaseId[eq]:' + JSON.stringify(caseId),
      order_by: 'occurredAt[DescNullsLast],id[DescNullsLast]',
      starting_after: cursor,
      limit: 60,
      depth: 0,
      fields: 'id,body,draftBody,occurredAt,senderType,direction,deliveryStatus,proposalStatus,replyDecision,callTranscription,callRecording',
    },
  });
  signal?.throwIfAborted();
  const page = readRestCollection<ConversationMessage>(response, 'supportMessages');
  return { ...page, records: page.records.map(message => ({
    ...message,
    ...(typeof message.body === 'string' && { body: storedMessageText(message.body) }),
    ...(typeof message.draftBody === 'string' && { draftBody: storedMessageText(message.draftBody) }),
  })) };
}

export async function loadReplyRecipient(client: Pick<RestApiClient, 'get'>, record: ReplyCase, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const id = record.externalIdentityId;
  if (!id || replyLinkFor(record) || !['WHATSAPP', 'EMAIL', 'INSTAGRAM', 'TELEGRAM'].includes(record.channel ?? '')) {
    return { identity: null, aliases: [] };
  }
  if (!isRecordUuid(id)) throw new Error('IDENTITY_INVALID');

  // Both reads depend only on the case. Never expose a partial WhatsApp result.
  type Identity = ReplyIdentity & { id: string };
  const [response, aliasResponse] = await Promise.all([
    client.get<{ data?: { supportExternalIdentity?: Identity } }>('/rest/supportExternalIdentities/' + id, {
      query: { fields: 'id,externalUserId', depth: 0 }, signal,
    }),
    record.channel === 'WHATSAPP' ? client.get('/rest/supportIdentityAliases', {
      query: { fields: 'aliasType,aliasValue', filter: 'externalIdentityId[eq]:' + JSON.stringify(id), limit: 60, depth: 0 }, signal,
    }) : undefined,
  ]);
  signal?.throwIfAborted();
  const identity = response.data?.supportExternalIdentity;
  if (!identity || identity.id !== id) throw new Error('IDENTITY_UNAVAILABLE');
  if (record.channel !== 'WHATSAPP') return { identity, aliases: [] };
  const page = readRestCollection<ReplyAlias>(aliasResponse, 'supportIdentityAliases');
  if (page.nextCursor) throw new Error('ALIASES_UNAVAILABLE');
  return { identity, aliases: page.records };
}

export function mergeConversationMessages(current: ConversationMessage[], older: ConversationMessage[]): ConversationMessage[] {
  const unique = new Map(older.map(message => [message.id, message]));
  for (const message of current) unique.set(message.id, message);
  return sortMessagesChronologically([...unique.values()]);
}

export async function decideConversationProposal(
  client: Pick<RestApiClient, 'post'>, messageId: string, confirmed: boolean, message: string,
): Promise<Exclude<ProposalStatus, 'PENDING'>> {
  const proposalStatus = confirmed ? 'CONFIRMED' : 'DISCARDED';
  const response = await client.post<{ ok: boolean; messageId: string; proposalStatus: string }>(
    '/s/omnichannel/v1/proposals/decide',
    { messageId, confirmed, ...(confirmed ? { message } : {}) },
  );
  if (response?.ok !== true || response.messageId !== messageId || response.proposalStatus !== proposalStatus) {
    throw new Error('PROPOSAL_RESPONSE_INVALID');
  }
  return proposalStatus;
}

export function proposalDecisionError(error: unknown): string {
  if (error instanceof RestApiClientError) {
    const body = error.body as { error?: { code?: string } } | undefined;
    switch (body?.error?.code) {
      case 'PROPOSAL_DECISION_IN_PROGRESS': return t("The decision is being sent. Refresh the history in a few seconds.");
      case 'N8N_WAIT_RETRYABLE': return t("Wait rejected the request. Check that the execution is waiting, then retry the same decision.");
      case 'N8N_WAIT_UNCERTAIN': return t("n8n did not confirm receipt. Check the execution before trying again.");
      case 'PROPOSAL_ALREADY_DECIDED': return t("This suggestion already has a decision. Refresh the history.");
    }
    if (error.status === 401 || error.status === 403) return 'Tu usuario necesita permiso para editar este mensaje.';
    if (error.status === 409) return t("The reply has another decision in progress or awaiting verification. Refresh the conversation and check the execution in n8n.");
    if (error.status === 404) return t("Could not find the suggested reply or its n8n execution. Refresh the conversation and check the Wait node.");
    if (error.status === 422) return t("Check the suggested reply text and the n8n settings.");
  }
  return t("Could not verify the decision. Check the execution in n8n before trying again.");
}
