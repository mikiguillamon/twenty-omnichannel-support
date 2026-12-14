import { categoryFields, categoryIds, checkCategories, resolveCategories, type Category, type Categorized } from '../categories.ts';
import { categoryFailure } from '../category-api.ts';
import { createHash } from 'node:crypto';
import { type IngestEvent, IngestError, isRecordId, keys, normalizeEvent, type GroupingMode, type ConversationPatch, type DeliveryStatus } from './contract.ts';
import { createProposal, type PrivateProposalStorage, type ProposalReceipt } from '../proposals/create.ts';
import { n8nWaitUrl } from '../proposals/n8n-wait.ts';

/** One repository per workspace. Implemented by Twenty's authenticated REST client. */
export type DbRecord = Categorized & { id: string; [key: string]: unknown };
export type Filter = Record<string, string | readonly string[]>;
export type DeliveryUpdate = { deliveryStatus: DeliveryStatus; sentAt?: string; deliveredAt?: string };
export interface IngestionStore {
  listCategories(): Promise<Category[]>;
  list(resource: string, filter: Filter, limit?: number): Promise<DbRecord[]>;
  get(resource: string, id: string): Promise<DbRecord | null>;
  create(resource: string, data: Record<string, unknown>): Promise<DbRecord>;
  update(resource: string, id: string, data: Record<string, unknown>): Promise<DbRecord>;
  updateMessageDelivery(messageId: string, previousStatuses: readonly DeliveryStatus[], changes: DeliveryUpdate): Promise<boolean>;
  advanceCaseActivity(caseId: string, occurredAt: string, recoveredChanges?: Record<string, unknown>): Promise<void>;
  linkPersonIfMissing(resource: 'supportExternalIdentities' | 'supportCases', id: string, personId: string): Promise<void>;
  linkMessageIfMissing(messageId: string, caseId: string): Promise<void>;
}
export type IngestResult = Partial<ProposalReceipt> & {
  ok: true;
  status: 'created' | 'duplicate' | 'status_updated';
  channelId: string;
  identityId: string | null;
  personId: string | null;
  caseId: string | null;
  messageId: string;
  reviewRequired: boolean;
  stableId: boolean;
};
const string = (value: unknown): string => typeof value === 'string' ? value : '';
const text = (value: unknown): string => string(value).trim();
const recordId = (value: unknown): string => text(value);
const isContinuable = (value: unknown) => [
  'NEW', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'HUMAN_REQUIRED', 'WAITING_INTERNAL',
  'AUTOMATED', 'INFORMATIONAL',
].includes(string(value));
const digits = (value: string) => value.replace(/\D/g, '');
const hours = (raw: unknown, fallback: number, min: number): number => {
  const value = raw === null || raw === undefined ? fallback : Number(raw);
  return Number.isInteger(value) && value >= min && value <= 8760 ? value : fallback;
};

function duplicateKey(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as { status?: number; message?: string; body?: unknown };
  return e.status === 409 || /unique|duplicate|already exists/i.test(String(e.message ?? '') + JSON.stringify(e.body ?? ''));
}
async function first(store: IngestionStore, resource: string, filter: Filter) {
  const records = await store.list(resource, filter, 2);
  return records[0] ?? null;
}
async function insertUnique(
  store: IngestionStore, resource: string, key: string, data: Record<string, unknown>,
): Promise<{record: DbRecord; created: boolean}> {
  try { return {record: await store.create(resource, data), created: true}; } catch (error) {
    if (!duplicateKey(error)) throw error;
    const existing = await first(store, resource, { externalKey: key });
    if (existing) return {record: existing, created: false};
    throw error;
  }
}
const verifyCase = (
  candidate: DbRecord | null, channelId: string,
  identityId: string | null, personId: string | null, email: string,
  allowEmailMatch: boolean,
): boolean => {
  if (!candidate || recordId(candidate.channelInstanceId) !== channelId) return false;
  if (!identityId && !personId && !(allowEmailMatch && email)) return false;
  const linkedIdentity = recordId(candidate.externalIdentityId);
  const linkedPerson = recordId(candidate.personId);
  if (linkedIdentity && linkedIdentity !== identityId) return false;
  if (linkedPerson && linkedPerson !== personId) return false;
  // An unverified email from a chat never authorizes attaching to a known case.
  return (Boolean(identityId) && linkedIdentity === identityId)
    || (Boolean(personId) && linkedPerson === personId)
    || (allowEmailMatch && Boolean(email) && text(candidate.originEmail).toLowerCase() === email.toLowerCase());
};

type PersonResolution = { personId: string | null; review: boolean };
const namedChatRequested = (event: IngestEvent) => event.createPersonFromChat === true &&
  Boolean(event.contactFirstName || event.contactLastName);
/**
 * Enrich a Person only when their identity was verified or the message's email matches.
 * Both native name parts must be present in the REST representation before a partial
 * update, otherwise we risk wiping a curated value that was omitted from a projection.
 */
async function fillMissingPersonName(
  event: IngestEvent, store: IngestionStore, person: DbRecord, channelType: string,
): Promise<void> {
  const firstName = event.contactFirstName;
  const lastName = event.contactLastName;
  if (!firstName && !lastName) return;
  const personEmail = person.emails && typeof person.emails === 'object'
    ? text((person.emails as Record<string, unknown>).primaryEmail).toLowerCase() : '';
  const verifiedId = event.personVerified && event.personId === person.id;
  const verifiedEmail = Boolean(event.contactEmail) && personEmail === event.contactEmail &&
    (channelType === 'EMAIL' || event.personVerified);
  if (!verifiedId && !verifiedEmail) return;

  const current = person.name && typeof person.name === 'object' ? person.name : (await store.get('people', person.id))?.name;
  if (!current || typeof current !== 'object') return;
  const existing = current as Record<string, unknown>;
  if (!Object.hasOwn(existing, 'firstName') || !Object.hasOwn(existing, 'lastName')) return;
  const nextFirst = text(existing.firstName) || firstName;
  const nextLast = text(existing.lastName) || lastName;
  if (nextFirst === text(existing.firstName) && nextLast === text(existing.lastName)) return;
  await store.update('people', person.id, { name: { firstName: nextFirst, lastName: nextLast } });
}

async function enrichLinkedPerson(event: IngestEvent, store: IngestionStore, personId: string, channelType: string) {
  if ((!event.contactFirstName && !event.contactLastName) || (!event.personVerified && channelType !== 'EMAIL')) return;
  const person = await store.get('people', personId);
  if (person) await fillMissingPersonName(event, store, person, channelType);
}

async function personFor(event: IngestEvent, store: IngestionStore, channelType: string): Promise<PersonResolution> {
  if (event.personId && event.personVerified) {
    const person = await store.get('people', event.personId);
    if (!person) throw new IngestError('UNKNOWN_PERSON', 'The supplied verified personId was not found', 409);
    await fillMissingPersonName(event, store, person, channelType);
    return { personId: person.id, review: false };
  }
  // Transport-derived email is trustworthy for EMAIL. Other channels need an explicit verification signal.
  if (channelType !== 'EMAIL' && !event.personVerified) return { personId: null, review: false };
  const email = event.contactEmail || (channelType === 'EMAIL' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(event.externalUserId) ? event.externalUserId : '');
  if (!email) return { personId: null, review: false };
  const existing = await store.list('people', { 'emails.primaryEmail': email }, 2);
  if (existing.length > 1) return { personId: null, review: true };
  if (existing[0]) {
    await fillMissingPersonName(event, store, existing[0], channelType);
    return { personId: existing[0].id, review: false };
  }
  // The CHAT path creates its deterministic Person only after ownership and routing are settled.
  if (namedChatRequested(event)) return { personId: null, review: false };
  // Full display names are ambiguous (compound given names and surnames).
  // Use explicit firstName/lastName when possible; otherwise preserve name as display-first-name.
  const firstName = event.contactFirstName || (event.contactLastName ? '' : event.contactName);
  const lastName = event.contactLastName;
  try {
    const person = await store.create('people', {
      emails: { primaryEmail: email },
      name: { firstName: firstName || '', lastName },
    });
    return { personId: person.id, review: false };
  } catch (error) {
    // An independent execution may have created the same person between read and create.
    if (!duplicateKey(error)) throw error;
    const reread = await store.list('people', { 'emails.primaryEmail': email }, 2);
    if (reread.length === 1) {
      await fillMissingPersonName(event, store, reread[0], channelType);
      return { personId: reread[0].id, review: false };
    }
    return { personId: null, review: true };
  }
}

// PN and LID have unique, account-scoped keys. One indexed OR per table is
// enough, but a missing alias must keep its place when we create it later.
async function identityRows(
  store: IngestionStore, resource: 'supportIdentityAliases' | 'supportExternalIdentities', externalKeys: string[],
) {
  // Keep the original single-key query for unusual provider identifiers with REST delimiters.
  if (externalKeys.length < 2 || externalKeys.some(key => !/^[\w@.:+/-]+$/.test(key))) {
    return Promise.all(externalKeys.map(externalKey => first(store, resource, { externalKey })));
  }
  const rows = await store.list(resource, { externalKey: externalKeys }, externalKeys.length);
  const byKey = new Map<string, DbRecord>();
  for (const row of rows) {
    const key = string(row.externalKey);
    if (!externalKeys.includes(key) || byKey.has(key)) throw Error('Unexpected identity lookup response');
    byKey.set(key, row);
  }
  return externalKeys.map(key => byKey.get(key) ?? null);
}

async function lookupIdentity(event: IngestEvent, store: IngestionStore, scope: ReturnType<typeof keys>) {
  const userKeys = new Set(scope.identityKey ? [scope.identityKey] : []);
  // Older clients could create a USER key without creating the corresponding PN/LID alias.
  if (event.routingMode === 'CHAT') {
    for (const alias of scope.aliases) userKeys.add(scope.ns + ':USER:' + alias.aliasValue);
  }
  const [aliasMatches, userMatches] = await Promise.all([
    identityRows(store, 'supportIdentityAliases', scope.aliases.map(alias => alias.externalKey)),
    identityRows(store, 'supportExternalIdentities', [...userKeys]),
  ]);
  const matches = [...new Set([...aliasMatches.map(a => recordId(a?.externalIdentityId)),
    ...userMatches.map(row => recordId(row?.id))].filter(Boolean))];
  const conflictingJids = event.routingMode === 'CHAT' && new Set(scope.aliases.map(a => a.aliasType)).size !== scope.aliases.length;
  return { aliasMatches, keyed: userMatches.find(Boolean), matches, ambiguous: matches.length > 1 || conflictingJids };
}

async function identityFor(
  event: IngestEvent, store: IngestionStore, scope: ReturnType<typeof keys>, channelId: string,
) {
  const { matches, aliasMatches, keyed, ambiguous } = await lookupIdentity(event, store, scope);
  const chat = event.routingMode === 'CHAT';
  if (ambiguous) return { identityId: null, review: true };
  let identityId = matches[0] || null;
  if (!identityId && scope.identityKey) {
    // Use the same PN key for simultaneous first events that list PN/LID in opposite orders.
    const keyedByJid = scope.aliases.some(a => scope.identityKey === scope.ns + ':USER:' + a.aliasValue);
    const preferred = chat && keyedByJid ? scope.aliases.find(a => a.aliasType === 'WHATSAPP_PN') ?? scope.aliases[0] : undefined;
    const userId = preferred?.aliasValue || event.externalUserId;
    const externalKey = preferred ? scope.ns + ':USER:' + userId : scope.identityKey;
    const { record: created } = await insertUnique(store, 'supportExternalIdentities', externalKey, {
      externalKey, provider: scope.provider,
      externalUserId: userId, externalAccountId: scope.accountId,
      displayName: event.contactName || event.contactEmail || event.externalUserId,
      verified: false, lastSeenAt: event.message.occurredAt, channelInstanceId: channelId,
    });
    identityId = created.id;
  }
  if (identityId) {
    const identity = keyed?.id === identityId ? keyed : await store.get('supportExternalIdentities', identityId);
    if (!identity) throw new IngestError('IDENTITY_MISSING', 'The linked identity no longer exists', 409);
    if ((chat || recordId(identity.channelInstanceId)) && recordId(identity.channelInstanceId) !== channelId) {
      return { identityId: null, review: true };
    }
    if (chat && (!text(identity.externalKey).startsWith(scope.ns + ':USER:') ||
        (identity.provider && identity.provider !== scope.provider) ||
        (identity.externalAccountId && identity.externalAccountId !== scope.accountId))) {
      return { identityId: null, review: true };
    }
    for (let i = 0; i < scope.aliases.length; i++) {
      if (aliasMatches[i]) continue;
      const alias = scope.aliases[i];
      const { record } = await insertUnique(store, 'supportIdentityAliases', alias.externalKey, {
        externalKey: alias.externalKey, aliasValue: alias.aliasValue, aliasType: alias.aliasType,
        evidence: 'Provider event: remoteJid/remoteJidAlt',
        lastSeenAt: event.message.occurredAt, externalIdentityId: identityId,
      });
      if (recordId(record.externalIdentityId) !== identityId) return { identityId: null, review: true };
    }
  }
  return { identityId, review: false };
}

async function connectIdentity(
  store: IngestionStore, identityId: string | null, personId: string | null, chat = false,
): Promise<{ personId: string | null; review: boolean }> {
  if (!identityId) return { personId, review: false };
  const identity = await store.get('supportExternalIdentities', identityId);
  if (!identity) throw new IngestError('IDENTITY_MISSING', 'Identity disappeared', 409);
  const linked = recordId(identity.personId);
  if (linked && personId && linked !== personId) return { personId: null, review: true };
  const selected = linked || personId;
  if (selected && !linked) {
    if (chat) {
      await store.linkPersonIfMissing('supportExternalIdentities', identityId, selected);
      if ((await store.get('supportExternalIdentities', identityId))?.personId !== selected) return { personId: null, review: true };
    } else await store.update('supportExternalIdentities', identityId, { personId: selected });
  }
  return { personId: selected || null, review: false };
}

/** UUIDv5 with an application-specific namespace; Twenty 2.50 accepts UUID versions 1–5. */
function scopedUuid(name: string) {
  const namespace = Buffer.from('a08c01af21f64e23a324f2f23378ad83', 'hex');
  const hash = createHash('sha1').update(namespace).update(name).digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString('hex');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

async function namedChatPerson(
  event: IngestEvent, store: IngestionStore, identityId: string, caseId: string,
): Promise<PersonResolution> {
  const [identity, conversation] = await Promise.all([
    store.get('supportExternalIdentities', identityId), store.get('supportCases', caseId),
  ]);
  if (!identity || !conversation || conversation.externalIdentityId !== identityId ||
      (identity.personId && conversation.personId && identity.personId !== conversation.personId)) {
    return { personId: null, review: true };
  }
  let personId = recordId(identity.personId) || recordId(conversation.personId);
  if (!personId) {
    personId = scopedUuid('person:' + identityId);
    if (!await store.get('people', personId)) {
      try {
        await store.create('people', { id: personId,
          name: { firstName: event.contactFirstName, lastName: event.contactLastName },
          ...(event.personVerified && event.contactEmail ? { emails: { primaryEmail: event.contactEmail } } : {}),
        });
      } catch (error) {
        // A concurrent insert, or an insert whose response was lost, is already durable.
        if (!await store.get('people', personId)) throw error;
      }
    }
  }
  if (!identity.personId) {
    await store.linkPersonIfMissing('supportExternalIdentities', identityId, personId);
    // A manual link made during creation takes precedence.
    personId = recordId((await store.get('supportExternalIdentities', identityId))?.personId);
    if (!personId) throw new IngestError('CHAT_PERSON_LINK_PENDING', 'Retry the message to finish linking its Person', 409);
  }
  if (!conversation.personId) await store.linkPersonIfMissing('supportCases', caseId, personId);
  const saved = await store.get('supportCases', caseId);
  return saved?.personId === personId ? { personId, review: false } : { personId: null, review: true };
}

/**
 * Categories and conversation types are workspace-scoped records, not SELECT options.
 * The unique code index is authoritative: if two integrations create the same code,
 * reuse the row committed by the winner without modifying its curated name or state.
 */
async function catalogByIdOrCode(
  store: IngestionStore, resource: 'supportCategories' | 'supportTypes',
  id: string | null | undefined, code: string | null | undefined,
  kind: 'CATEGORY' | 'TYPE', validateOnly = false,
): Promise<DbRecord | null> {
  if (id === null || code === null) return null;
  let record = id
    ? await store.get(resource, id)
    : code ? await first(store, resource, { code }) : null;

  // Only a valid *code* may create new records; an unknown UUID never does.
  if (!record && code) {
    if (validateOnly) return null;
    try {
      // `name` is a built-in base field automatically provided by Twenty.
      record = await store.create(resource, { name: code, code, enabled: true });
    } catch (error) {
      if (!duplicateKey(error)) throw error;
      // Another request inserted the same code after our read. Resolve it.
      record = await first(store, resource, { code });
      if (!record) {
        throw new IngestError(kind + '_CREATE_CONFLICT',
          'The catalog record was created concurrently but is not yet readable; retry the same message ID', 409);
      }
    }
  }
  // Never silently reactivate an intentionally disabled catalog entry.
  if (!record || record.enabled === false) {
    throw new IngestError('UNKNOWN_' + kind,
      kind === 'CATEGORY' ? 'Category is not available in this workspace' : 'Type is not available in this workspace', 422);
  }
  return record;
}

async function validateChatReferences(event: IngestEvent, store: IngestionStore) {
  const { categoryId, categoryCode, typeId, typeCode } = event.conversation;
  const verifiedPerson = event.personVerified && event.personId;
  if (verifiedPerson && !isRecordId(verifiedPerson)) throw new IngestError('INVALID_PERSON', 'Verified personId must be a UUID');
  const [person] = await Promise.all([
    verifiedPerson ? store.get('people', verifiedPerson) : null,
    categoryId || categoryCode ? catalogByIdOrCode(store, 'supportCategories', categoryId, categoryCode, 'CATEGORY', true) : null,
    event.conversation.categories ? store.listCategories().then(rows=>checkCategories(rows,event.conversation.categories!)).catch(categoryFailure) : null,
    typeId || typeCode ? catalogByIdOrCode(store, 'supportTypes', typeId, typeCode, 'TYPE', true) : null,
  ]);
  if (verifiedPerson && !person) throw new IngestError('UNKNOWN_PERSON', 'The supplied verified personId was not found', 409);
}

/** Resolve caller-supplied metadata only after the channel and record ownership were verified. */
async function conversationUpdates(
  patch: ConversationPatch, store: IngestionStore,
): Promise<Record<string, unknown>> {
  const data: Record<string, unknown> = {};
  for (const field of ['status', 'subject', 'tags', 'customTags', 'resolution', 'automation', 'technicalStatus',
    'assignedTo', 'followUp', 'followUpAt', 'summary', 'comments', 'language', 'transcription'] as const) {
    if (Object.hasOwn(patch, field)) data[field] = patch[field];
  }
  if (Object.hasOwn(patch, 'recordingUrl')) {
    data.recording = patch.recordingUrl
      ? { primaryLinkUrl: patch.recordingUrl, primaryLinkLabel: 'Grabación de la conversación' }
      : null;
  }
  if (patch.categories) {
    const ids = await resolveCategories({
      listCategories:()=>store.listCategories(),
      createCategory:data=>store.create('supportCategories',data),
    },await store.listCategories(),patch.categories).catch(categoryFailure);
    Object.assign(data,categoryFields(ids));
  }
  if (Object.hasOwn(patch, 'categoryId') || Object.hasOwn(patch, 'categoryCode')) {
    const category = await catalogByIdOrCode(store, 'supportCategories',
      patch.categoryId, patch.categoryCode, 'CATEGORY');
    data.categoryId = category?.id ?? null;
  }
  if (Object.hasOwn(patch, 'typeId') || Object.hasOwn(patch, 'typeCode')) {
    const type = await catalogByIdOrCode(store, 'supportTypes',
      patch.typeId, patch.typeCode, 'TYPE');
    data.caseTypeId = type?.id ?? null;
  }
  return data;
}

/**
 * Auto-group chats inside a channel's configured activity window.
 * Never choose between multiple eligible cases: neither a phone number nor a
 * Person is enough to identify which of two open conversations is the subject.
 */
async function continuableCaseFor(
  event: IngestEvent, store: IngestionStore, channel: DbRecord,
  identityId: string | null, personId: string | null,
): Promise<{ record: DbRecord | null; ambiguous: boolean }> {
  const allowEmailMatch = event.personVerified && Boolean(event.contactEmail);
  if (!identityId && !personId && !(allowEmailMatch && event.contactPhone)) {
    return { record: null, ambiguous: false };
  }
  const filters: Filter[] = [];
  if (identityId) filters.push({ externalIdentityId: identityId, channelInstanceId: channel.id });
  if (personId) filters.push({ personId, channelInstanceId: channel.id });
  // Backward compatibility for cases created before their Person/identity was linked:
  // verified email AND the same phone are required, never email alone.
  if (allowEmailMatch && event.contactPhone) {
    filters.push({ originEmail: event.contactEmail, channelInstanceId: channel.id });
  }
  const batches = await Promise.all(filters.map(filter => store.list('supportCases', filter, 60)));
  // The REST API caps list results. A truncated candidate set is unsafe to auto-select.
  if (batches.some(batch => batch.length >= 60)) return { record: null, ambiguous: true };
  const candidates = [...new Map(batches.flat().map(row => [row.id, row])).values()];
  const eventTime = Date.parse(event.message.occurredAt);
  const continuationMs = hours(channel.continuationHours, 72, 1) * 3_600_000;
  const reopenMs = hours(channel.reopenHours, 48, 0) * 3_600_000;
  const active: DbRecord[] = [];
  const resolved: DbRecord[] = [];

  for (const candidate of candidates) {
    if (!verifyCase(candidate, channel.id, identityId, personId, event.contactEmail, allowEmailMatch)) continue;
    const byIdentity = Boolean(identityId) && recordId(candidate.externalIdentityId) === identityId;
    const byPerson = Boolean(personId) && recordId(candidate.personId) === personId;
    const savedPhone = digits(text(candidate.originPhone));
    const receivedPhone = digits(event.contactPhone);
    if (!byIdentity && !byPerson && (!savedPhone || !receivedPhone || savedPhone !== receivedPhone)) continue;
    // A Person may use several numbers: never join different phone lines on Person alone.
    if (!byIdentity && savedPhone && receivedPhone && savedPhone !== receivedPhone) continue;

    const last = Date.parse(text(candidate.lastMessageAt));
    if (!Number.isFinite(last) || !Number.isFinite(eventTime)) continue;
    const elapsed = eventTime - last;
    // Allow a small provider timestamp skew, but not stale events from a prior session.
    if (elapsed < -5 * 60_000) continue;
    if (isContinuable(candidate.status) && elapsed <= continuationMs) {
      active.push(candidate);
    } else if (string(candidate.status) === 'RESOLVED' &&
      reopenMs > 0 && elapsed <= reopenMs &&
      event.conversation.status &&
      !['RESOLVED', 'CLOSED'].includes(event.conversation.status)) {
      // A resolved case is reopened only when the new event explicitly requests
      // an active status. CLOSED remains terminal without an explicit reference.
      resolved.push(candidate);
    }
  }
  if (active.length === 1) return { record: active[0], ambiguous: false };
  if (active.length > 1) return { record: null, ambiguous: true };
  if (resolved.length === 1) return { record: resolved[0], ambiguous: false };
  if (resolved.length > 1) return { record: null, ambiguous: true };
  return { record: null, ambiguous: false };
}

async function directChatCase(
  store: IngestionStore, scope: ReturnType<typeof keys>, chatKey: string, channelId: string, identityId: string,
): Promise<{ record: DbRecord | null; ambiguous: boolean }> {
  const canonical = await first(store, 'supportCases', { externalKey: chatKey });
  if (canonical) return { record: canonical, ambiguous: false };
  const history = await store.list('supportCases', { channelInstanceId: channelId, externalIdentityId: identityId }, 60);
  if (history.length >= 60) return { record: null, ambiguous: true };
  // Only adopt case keys that earlier integrations used for direct messages.
  // Keep their original keys so existing workflows can still reference them.
  const candidates = history.filter(row => {
    const key = text(row.externalKey);
    return key.startsWith(scope.ns + ':CASE-MESSAGE:') || key.startsWith(scope.ns + ':ISSUE:standalone-auto:');
  });
  const waPrefix = scope.ns + ':ISSUE:wa-chat:';
  const namedChats = scope.channelType === 'WHATSAPP'
    ? history.filter(row => text(row.externalKey).startsWith(waPrefix)) : [];
  if (namedChats.length) {
    const [aliases, identity] = await Promise.all([
      store.list('supportIdentityAliases', { externalIdentityId: identityId }, 60),
      store.get('supportExternalIdentities', identityId),
    ]);
    if (aliases.length >= 60) return { record: null, ambiguous: true };
    const jids = new Set([text(identity?.externalUserId),
      ...aliases.filter(row => row.externalKey === scope.ns + ':' + row.aliasValue).map(row => text(row.aliasValue))]);
    candidates.push(...namedChats.filter(row => {
      const jid = text(row.externalKey).slice(waPrefix.length);
      return /^\d+@(s\.whatsapp\.net|lid)$/.test(jid) && jids.has(jid);
    }));
  }
  return { record: candidates.length === 1 ? candidates[0] : null, ambiguous: candidates.length > 1 };
}

async function caseFor(
  event: IngestEvent, store: IngestionStore, scope: ReturnType<typeof keys>,
  channel: DbRecord, identityId: string | null, personId: string | null, review: boolean, recovering = false,
) {
  const mode = (text(channel.groupingMode) || (scope.channelType === 'EMAIL' ? 'THREAD' : 'HYBRID')) as GroupingMode;
  const safeIdentity = review ? null : identityId;
  let safePerson = review ? null : personId;
  const ref = event.message;
  const chat = event.routingMode === 'CHAT';
  const byThread = mode === 'THREAD' || chat;
  const threadKey = ref.threadId ? scope.ns + ':THREAD:' + ref.threadId : '';
  const issueKey = ref.issueKey ? scope.ns + ':ISSUE:' + ref.issueKey : '';
  const chatKey = chat && safeIdentity && !ref.caseId && !ref.replyToExternalId && !issueKey && !threadKey
    ? scope.ns + ':CHAT:' + safeIdentity : '';
  let candidate: DbRecord | null = null;
  if (!review && ref.caseId) candidate = await store.get('supportCases', ref.caseId);
  if (!review && !candidate && ref.replyToExternalId) {
    const original = await first(store, 'supportMessages', { externalKey: scope.ns + ':MESSAGE:' + ref.replyToExternalId });
    if (original?.supportCaseId) candidate = await store.get('supportCases', recordId(original.supportCaseId));
  }
  if (!review && !candidate && issueKey) candidate = await first(store, 'supportCases', { externalKey: issueKey });
  if (!review && !candidate && byThread && threadKey) {
    candidate = await first(store, 'supportCases', { externalKey: threadKey });
  }
  if (chat && !safeIdentity) review = true;
  if (chat && !candidate && (ref.caseId || ref.replyToExternalId)) review = true;
  if (!review && chatKey && safeIdentity) {
    const found = await directChatCase(store, scope, chatKey, channel.id, safeIdentity);
    candidate = found.record;
    review = found.ambiguous;
  }
  const standaloneNotice = ref.issueKey.startsWith('standalone-auto:');
  const automatic = !chat && (mode === 'HYBRID' || mode === 'SESSION') &&
    (!ref.issueKey || standaloneNotice) && !ref.caseId && !ref.replyToExternalId;
  if (!review && !candidate && automatic) {
    const found = await continuableCaseFor(event, store, channel, safeIdentity, safePerson);
    if (found.ambiguous) {
      if (string(channel.ambiguousAction) !== 'NEW') review = true;
    } else {
      candidate = found.record;
    }
  }
  const allowEmailMatch = scope.channelType === 'EMAIL' || event.personVerified;
  if (chat && candidate?.personId && !safePerson && safeIdentity && candidate.externalIdentityId === safeIdentity) {
    // The other first event may have just finished its Person link.
    safePerson = recordId((await store.get('supportExternalIdentities', safeIdentity))?.personId) || null;
  }
  const belongsToContact = (row: DbRecord) =>
    (!chat || (Boolean(safeIdentity) && row.externalIdentityId === safeIdentity && caseInScope(row, scope))) &&
    verifyCase(row, channel.id, safeIdentity, safePerson, event.contactEmail, allowEmailMatch);
  if (candidate && !belongsToContact(candidate)) {
    review = true;
    candidate = null;
  }
  // A new, unreferenced chat with an identified interlocutor is a legitimate
  // first case. Unidentified or ambiguous chats follow the channel's policy.
  const identifiable = Boolean(safeIdentity || safePerson);
  if (!candidate && !review && !chat && (
    mode === 'MANUAL' ||
    (mode === 'THREAD' && !ref.threadId && !issueKey) ||
    (automatic && !identifiable && !standaloneNotice && string(channel.ambiguousAction) !== 'NEW')
  )) review = true;

  // Resolve taxonomy only after the candidate has passed ownership checks, so
  // a mismatched case reference cannot mutate metadata on that case.
  const metadata = await conversationUpdates(event.conversation, store);
  // Keep a convenient case-level link for telephone calls, without changing other channels.
  if (scope.channelType === 'PHONE' && ref.callRecordingUrl && !Object.hasOwn(metadata, 'recording')) {
    metadata.recording = { primaryLinkUrl: ref.callRecordingUrl, primaryLinkLabel: 'Audio de la llamada' };
  }
  if (scope.channelType === 'PHONE' && ref.callTranscription && !Object.hasOwn(metadata, 'transcription')) {
    metadata.transcription = ref.callTranscription;
  }

  const reviewKey = scope.ns + ':REVIEW-MESSAGE:' + event.messageKey;
  const caseKey = candidate?.externalKey ? text(candidate.externalKey)
    : (review ? reviewKey
      : issueKey || (byThread ? threadKey : '') || chatKey || scope.ns + ':CASE-MESSAGE:' + event.messageKey);

  let reused = Boolean(candidate);
  if (!candidate) {
    const savedCase = await insertUnique(store, 'supportCases', caseKey, {
      externalKey: caseKey,
      subject: Object.hasOwn(metadata, 'subject') ? (metadata.subject ?? ref.subject) : ref.subject,
      channel: scope.channelType,
      resolution: 'PENDING',
      firstMessageAt: ref.occurredAt,
      lastMessageAt: ref.occurredAt,
      channelInstanceId: channel.id,
      ...(safeIdentity ? { externalIdentityId: safeIdentity } : {}),
      ...(safePerson ? { personId: safePerson } : {}),
      ...(event.contactEmail ? { originEmail: event.contactEmail } : {}),
      ...(event.contactPhone ? { originPhone: event.contactPhone } : {}),
      ...metadata,
      // Identity ambiguity always forces review, regardless of untrusted status.
      status: review ? 'HUMAN_REQUIRED' : (event.conversation.status ?? 'NEW'),
    });
    candidate = savedCase.record;
    if (!savedCase.created) {
      // A review case can lack an identity. Verify the per-message key, channel and
      // saved contact data when the original attempt saved only the case.
      const sameReviewMessage = review && candidate.externalKey === reviewKey &&
        candidate.channelInstanceId === channel.id && !candidate.externalIdentityId &&
        (chat ? recordId(candidate.personId) === (safePerson || '') : !candidate.personId) &&
        text(candidate.originEmail).toLowerCase() === event.contactEmail &&
        text(candidate.originPhone) === event.contactPhone;
      if (!sameReviewMessage && !belongsToContact(candidate)) {
        throw new IngestError('CASE_CONFLICT', 'The selected case belongs to a different identity', 409);
      }
      reused = chat && !review;
    }
  }
  if (reused) {
    const updates: Record<string, unknown> = { ...metadata };
    if (event.conversation.categories) {
      try { Object.assign(updates,categoryFields([...categoryIds(candidate),...categoryIds(metadata)])); }
      catch (error) { categoryFailure(error); }
    }
    if (safePerson && !candidate.personId) {
      if (chat) {
        await store.linkPersonIfMissing('supportCases', candidate.id, safePerson);
        if ((await store.get('supportCases', candidate.id))?.personId !== safePerson) {
          throw new IngestError('CASE_CONFLICT', 'The conversation is linked to a different Person', 409);
        }
      } else updates.personId = safePerson;
    }
    if (safeIdentity && !candidate.externalIdentityId) updates.externalIdentityId = safeIdentity;
    if (review) delete updates.status;
    if (recovering) {
      // A failed final link may leave a fully updated case behind. A later message wins atomically.
      await store.advanceCaseActivity(candidate.id, ref.occurredAt, updates);
    } else {
      if (Object.keys(updates).length) await store.update('supportCases', candidate.id, updates);
      const lastActivity = text(candidate.lastMessageAt);
      if (!lastActivity || Date.parse(ref.occurredAt) > Date.parse(lastActivity)) {
        await store.advanceCaseActivity(candidate.id, ref.occurredAt);
      }
    }
  }
  return { caseId: candidate.id, review };
}
// A legacy message with no delivery status can accept its first receipt of any kind.
const previousDeliveryStatuses: Record<DeliveryStatus, DeliveryStatus[]> = {
  PENDING: [],
  SENT: ['PENDING'],
  RECEIVED: ['PENDING', 'SENT'],
  DELIVERED: ['PENDING', 'SENT', 'RECEIVED'],
  FAILED: ['PENDING', 'SENT', 'RECEIVED'],
};

function statusChange(store: IngestionStore, messageId: string, newStatus: DeliveryStatus) {
  return store.updateMessageDelivery(messageId, previousDeliveryStatuses[newStatus], {
    deliveryStatus: newStatus,
    ...(newStatus === 'SENT' ? { sentAt: new Date().toISOString() } : {}),
    ...(newStatus === 'DELIVERED' ? { deliveredAt: new Date().toISOString() } : {}),
  });
}

type ProposalContext = { storage: PrivateProposalStorage; allowedOrigin?: string };

function configuredScope(event: IngestEvent, channel: DbRecord) {
  return keys(event, {
    channelType: text(channel.channelType),
    provider: text(channel.provider),
    externalIdentifier: text(channel.externalIdentifier),
  });
}

function messageData(event: IngestEvent, scope: ReturnType<typeof keys>, caseId?: string) {
  const ref = event.message;
  return {
    externalKey: scope.messageKey,
    ...(caseId ? { supportCaseId: caseId } : {}),
    direction: ref.direction,
    senderType: ref.senderType,
    body: ref.body,
    subject: ref.subject,
    occurredAt: ref.occurredAt,
    deliveryStatus: ref.deliveryStatus,
    provider: scope.provider,
    ...(event.externalId ? { providerMessageId: event.externalId } : {}),
    ...(ref.fromAddress ? { fromAddress: ref.fromAddress } : {}),
    ...(ref.toAddress ? { toAddress: ref.toAddress } : {}),
    ...(ref.providerChatId ? { providerChatId: ref.providerChatId } : {}),
    ...(ref.providerChatIdAlt ? { providerChatIdAlt: ref.providerChatIdAlt } : {}),
    ...(ref.providerAddressingMode ? { providerAddressingMode: ref.providerAddressingMode } : {}),
    ...(ref.replyToExternalId ? { replyToExternalKey: scope.ns + ':MESSAGE:' + ref.replyToExternalId } : {}),
    ...(ref.callTranscription ? { callTranscription: ref.callTranscription } : {}),
    ...(ref.callRecordingUrl ? { callRecording: { primaryLinkUrl: ref.callRecordingUrl, primaryLinkLabel: 'Audio de la llamada' } } : {}),
  };
}

const appendFields = new Set([
  'externalId', 'idempotencyKey', 'direction', 'senderType', 'body', 'text', 'subject',
  'occurredAt', 'fromAddress', 'toAddress', 'replyToExternalId', 'callTranscription', 'callRecordingUrl',
]);
const caseKeySeparators = [':THREAD:', ':ISSUE:', ':CASE-MESSAGE:', ':REVIEW-MESSAGE:', ':CHAT:'];
function caseInScope(row: DbRecord, scope: ReturnType<typeof keys>) {
  const key = text(row.externalKey);
  return !key.startsWith(scope.channelType + ':') || !caseKeySeparators.some(separator => key.includes(separator)) ||
    caseKeySeparators.some(separator => key.startsWith(scope.ns + separator));
}

/** Attach directly to a conversation, using its configured delivery scope. */
export async function appendMessage(value: unknown, store: IngestionStore): Promise<IngestResult> {
  const input = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const { caseId, message, provider, accountId } = input;
  if (!isRecordId(caseId) || !message || typeof message !== 'object' || Array.isArray(message) ||
      Object.keys(input).some(key => !['caseId', 'message', 'provider', 'accountId'].includes(key)) ||
      Object.keys(message).some(key => !appendFields.has(key))) {
    throw new IngestError('INVALID_APPEND', 'Expected the Twenty caseId and supported message fields');
  }
  const conversation = await store.get('supportCases', caseId);
  if (!conversation) throw new IngestError('UNKNOWN_CASE', 'The conversation could not be found', 404);
  const channelId = recordId(conversation.channelInstanceId);
  const channel = channelId ? await store.get('supportChannels', channelId) : null;
  if (!channel || channel.channelType !== conversation.channel) {
    throw new IngestError('CASE_CHANNEL_MISSING', 'The conversation needs a matching configured support channel', 409);
  }
  const event = normalizeEvent({
    channelCode: channel.code,
    channelType: channel.channelType,
    provider,
    accountId,
    message: { direction: 'OUTBOUND', ...message },
  });
  if (!event.stableId) throw new IngestError('MISSING_MESSAGE_ID', 'Provide a stable externalId or idempotencyKey');
  const scope = configuredScope(event, channel);
  if ((event.provider || event.accountId) && !caseInScope(conversation, scope)) {
    throw new IngestError('CASE_SCOPE_MISMATCH', 'The provider and account must match the conversation', 409);
  }
  const existing = await first(store, 'supportMessages', { externalKey: scope.messageKey });
  const { record, created } = existing
    ? { record: existing, created: false }
    : await insertUnique(store, 'supportMessages', scope.messageKey, messageData(event, scope, caseId));
  if (record.supportCaseId !== caseId || record.direction !== event.message.direction) {
    throw new IngestError('MESSAGE_CASE_CONFLICT', 'This message ID already belongs to a different conversation or direction', 409);
  }
  // Recover activity after a partial failure, using the saved message timestamp on retries.
  const occurredAt = text(record.occurredAt);
  if (Number.isFinite(Date.parse(occurredAt))) await store.advanceCaseActivity(caseId, occurredAt);
  return {
    ok: true,
    status: created ? 'created' : 'duplicate',
    channelId,
    identityId: recordId(conversation.externalIdentityId) || null,
    personId: recordId(conversation.personId) || null,
    caseId,
    messageId: record.id,
    reviewRequired: conversation.status === 'HUMAN_REQUIRED',
    stableId: true,
  };
}

export async function ingest(event: IngestEvent, store: IngestionStore, proposals?: ProposalContext): Promise<IngestResult> {
  const channel = await first(store, 'supportChannels', { code: event.channelCode });
  if (!channel) throw new IngestError('UNKNOWN_CHANNEL', 'Unknown channelCode', 404);
  const scope = configuredScope(event, channel);
  const proposedReply = event.proposedReply && {
    body: event.proposedReply.body,
    callbackUrl: n8nWaitUrl(event.proposedReply.callbackUrl, proposals?.allowedOrigin).href,
  };
  async function attachProposal(inbound: DbRecord): Promise<Partial<ProposalReceipt>> {
    if (!proposedReply || !proposals) return {};
    if (inbound.direction !== 'INBOUND') {
      throw new IngestError('PROPOSAL_CONFLICT', 'The source message must be incoming', 409);
    }
    return createProposal(store, proposals.storage, inbound, proposedReply);
  }
  let existing = await first(store, 'supportMessages', { externalKey: scope.messageKey });
  if (event.kind === 'status') {
    if (!existing) throw new IngestError('UNKNOWN_MESSAGE', 'Status references an unknown message', 404);
    const changed = await statusChange(store, existing.id, event.message.deliveryStatus);
    return {
      ok: true, status: changed ? 'status_updated' : 'duplicate',
      channelId: channel.id, caseId: recordId(existing.supportCaseId) || null,
      identityId: null, personId: null, messageId: existing.id,
      reviewRequired: false, stableId: true,
    };
  }
  // When channelType is omitted, the configured channel supplies the type for phone-derived IDs.
  const phone = event.contactPhone;
  const whatsappUser = scope.channelType === 'WHATSAPP' && /^\+[1-9]\d{7,14}$/.test(phone) &&
    (!event.routingMode || event.personVerified) ? phone.slice(1) + '@s.whatsapp.net' : '';
  const withIdentity = {
    ...event, externalUserId: event.externalUserId ||
      (scope.channelType === 'EMAIL' ? event.contactEmail : whatsappUser),
  };
  const scoped = keys(withIdentity, {
    channelType: scope.channelType, provider: scope.provider, externalIdentifier: scope.accountId,
  });
  const wantsNamedPerson = namedChatRequested(event);
  let identity: Awaited<ReturnType<typeof identityFor>> | undefined;
  let claim: { record: DbRecord; created: boolean } | undefined;
  if (event.routingMode === 'CHAT' && !existing?.supportCaseId) {
    if (!existing) await validateChatReferences(event, store);
    identity = await identityFor(withIdentity, store, scoped, channel.id);
    // The unique provider message key must be won before applying any Person or case effects.
    // Its UUID binds an interrupted request to its sender and normalized instructions.
    // A missing timestamp defaults to now, so recovery uses the originally stored timestamp.
    const { occurredAt: _occurredAt, ...message } = event.message;
    const claimId = scopedUuid('message:' + JSON.stringify([scope.messageKey, channel.id,
      identity.identityId || [withIdentity.externalUserId, scoped.aliases.map(a => a.aliasValue).sort()],
      event.contactEmail, event.contactPhone, event.personVerified, event.personId, event.contactFirstName,
      event.contactLastName, event.createPersonFromChat, message, event.conversation]));
    claim = existing ? { record: existing, created: false } : await insertUnique(store, 'supportMessages', scope.messageKey,
      { ...messageData(event, scope), id: claimId });
    if (claim.record.id !== claimId) {
      throw new IngestError('MESSAGE_CONFLICT', 'The provider message ID is already in use with different routing or content', 409);
    }
    if (claim.record.supportCaseId) existing = claim.record;
    withIdentity.message = { ...event.message, occurredAt: text(claim.record.occurredAt) };
  }
  if (existing && (event.routingMode !== 'CHAT' || existing.supportCaseId)) {
    // A retry may repair an older case that was stored before a Person was resolved.
    // Never replace a Person or identity that is already linked.
    const caseId = recordId(existing.supportCaseId) || null;
    const previous = caseId ? await store.get('supportCases', caseId) : null;
    if (proposedReply && recordId(previous?.channelInstanceId) !== channel.id) {
      throw new IngestError('PROPOSAL_CONFLICT', 'The source message belongs to a different channel', 409);
    }
    let identityId = recordId(previous?.externalIdentityId) || null;
    let personId = recordId(previous?.personId) || null;
    let reviewRequired = event.routingMode === 'CHAT' && previous?.externalKey === scope.ns + ':REVIEW-MESSAGE:' + event.messageKey;
    if (event.routingMode === 'CHAT') {
      if (!previous || previous.channelInstanceId !== channel.id || !caseInScope(previous, scope)) {
        throw new IngestError('MESSAGE_CONFLICT', 'The message ID belongs to a different conversation', 409);
      }
      if (reviewRequired && !identityId) {
        return { ok: true, status: 'duplicate', channelId: channel.id, caseId,
          identityId: null, personId: null, messageId: existing.id, reviewRequired, stableId: event.stableId };
      }
      const { matches, ambiguous } = await lookupIdentity(withIdentity, store, scoped);
      if (ambiguous || matches[0] !== identityId) {
        throw new IngestError('MESSAGE_CONFLICT', 'The message ID belongs to a different contact', 409);
      }
      if (event.personVerified && event.personId && identityId) {
        const linked = recordId((await store.get('supportExternalIdentities', identityId))?.personId);
        if ((personId && personId !== event.personId) || (linked && linked !== event.personId)) {
          return { ok: true, status: 'duplicate', channelId: channel.id, caseId, identityId, personId: null,
            messageId: existing.id, reviewRequired: true, stableId: event.stableId };
        }
      }
    }
    if (!reviewRequired && personId && previous && recordId(previous.channelInstanceId) === channel.id) {
      await enrichLinkedPerson(event, store, personId, scope.channelType);
    }
    if (!reviewRequired && previous && recordId(previous.channelInstanceId) === channel.id && !personId) {
      const previousEmail = text(previous.originEmail).toLowerCase();
      if (previousEmail && previousEmail !== event.contactEmail) {
        return { ok: true, status: 'duplicate', channelId: channel.id,
          caseId, identityId, personId: null, messageId: existing.id,
          reviewRequired: true, stableId: event.stableId };
      }
      const identity = identityId ? await store.get('supportExternalIdentities', identityId) : null;
      const knownExternalId = text(identity?.externalUserId);
      if (event.routingMode !== 'CHAT' && knownExternalId && event.externalUserId && knownExternalId !== event.externalUserId) {
        reviewRequired = true;
      } else {
        const linkedId = recordId(identity?.personId);
        const resolved = linkedId ? { personId: linkedId, review: false }
          : await personFor(event, store, scope.channelType);
        if (linkedId) await enrichLinkedPerson(event, store, linkedId, scope.channelType);
        if (resolved.review) reviewRequired = true;
        else if (resolved.personId) {
          const attached = await connectIdentity(store, identityId, resolved.personId, event.routingMode === 'CHAT');
          if (attached.review) reviewRequired = true;
          else if (attached.personId) {
            personId = attached.personId;
            if (event.routingMode === 'CHAT') {
              await store.linkPersonIfMissing('supportCases', caseId!, personId);
              if ((await store.get('supportCases', caseId!))?.personId !== personId) {
                personId = null;
                reviewRequired = true;
              }
            } else await store.update('supportCases', caseId!, { personId });
          }
        }
      }
    }
    if (wantsNamedPerson && !reviewRequired && !personId && identityId && caseId) {
      const named = await namedChatPerson(event, store, identityId, caseId);
      personId = named.personId;
      reviewRequired = named.review;
    }
    return { ok: true, status: 'duplicate', channelId: channel.id,
      caseId, identityId, personId: personId || null,
      messageId: existing.id, reviewRequired, stableId: event.stableId,
      ...await attachProposal(existing) };
  }
  identity ??= await identityFor(withIdentity, store, scoped, channel.id);
  const resolvedPerson = identity.review || (event.routingMode === 'CHAT' && !identity.identityId)
    ? { personId: null, review: true }
    : await personFor(withIdentity, store, scope.channelType);
  const link = identity.review || resolvedPerson.review
    ? { personId: null, review: true }
    : await connectIdentity(store, identity.identityId, resolvedPerson.personId, event.routingMode === 'CHAT');
  if (!identity.review && !link.review && link.personId && link.personId !== resolvedPerson.personId) {
    await enrichLinkedPerson(event, store, link.personId, scope.channelType);
  }
  const review = identity.review || resolvedPerson.review || link.review;
  const selectedCase = await caseFor(withIdentity, store, scoped, channel,
    identity.identityId, link.personId, review, claim?.created === false);

  let saved = claim;
  if (claim) {
    await store.linkMessageIfMissing(claim.record.id, selectedCase.caseId);
    const linked = await store.get('supportMessages', claim.record.id);
    if (!linked || linked.supportCaseId !== selectedCase.caseId) {
      throw new IngestError('MESSAGE_CONFLICT', 'The message could not be attached to the selected conversation', 409);
    }
    saved = { ...claim, record: linked };
  }
  const { record: created, created: didCreate } = saved ?? await insertUnique(
    store, 'supportMessages', scope.messageKey, messageData(event, scope, selectedCase.caseId));
  const person = wantsNamedPerson && !selectedCase.review && !link.personId && identity.identityId
    ? await namedChatPerson(event, store, identity.identityId, selectedCase.caseId) : link;
  return {
    ok: true,
    status: didCreate ? 'created' : 'duplicate',
    channelId: channel.id, caseId: recordId(created.supportCaseId) || selectedCase.caseId,
    identityId: review ? null : identity.identityId,
    personId: review ? null : person.personId,
    messageId: created.id, reviewRequired: selectedCase.review || person.review,
    stableId: event.stableId,
    ...await attachProposal(created),
  };
}
