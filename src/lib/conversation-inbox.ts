import type { RestApiClient } from 'twenty-client-sdk/rest';
import type { ReplyCase } from './reply-link.ts';
import { fetchAllRestRecords } from './rest-collections.ts';
import { categoryIds } from './categories.ts';
import { hasTag, readTag } from './tag-values.ts';

export const conversationChannels = {
  EMAIL: 'Email',
  WHATSAPP: 'WhatsApp',
  INSTAGRAM: 'Instagram',
  TELEGRAM: 'Telegram',
  PHONE: 'Calls',
} as const;

export const conversationStatuses = {
  NEW: 'New',
  IN_PROGRESS: 'In progress',
  WAITING_CUSTOMER: 'Waiting for the customer',
  HUMAN_REQUIRED: 'Needs human assistance',
  WAITING_INTERNAL: 'Internal review',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
  AUTOMATED: 'Automatic',
  INFORMATIONAL: 'Informational',
} as const;

export const conversationFollowUps = {
  NONE: 'No follow-up',
  REQUIRED: 'Needs follow-up',
  SCHEDULED: 'Scheduled',
  WAITING_RESPONSE: 'Waiting for a reply',
  IN_PROGRESS: 'Following up',
  COMPLETED: 'Completed',
  CANCELLED: 'Canceled',
} as const;

export const conversationTagLabels: Readonly<Record<string, string>> = {
  URGENT: 'Urgent', REPEAT: 'Repeated', VIP: 'VIP', ESCALATED: 'Escalated', FOLLOWUP: 'Follow-up',
};

export type ConversationChannel = keyof typeof conversationChannels;
export type ConversationStatus = keyof typeof conversationStatuses;
export type ConversationFollowUp = keyof typeof conversationFollowUps;
export type ConversationFilters = {
  search?: string;
  channel?: ConversationChannel;
  status?: ConversationStatus;
  followUp?: ConversationFollowUp;
  channelInstanceId?: string;
  caseTypeId?: string;
  categoryId?: string;
  tag?: string;
  customTag?: string;
  sort?: 'recent' | 'oldest';
};

export type ConversationRow = {
  id: string;
  subject?: string | null;
  channel?: ConversationChannel | null;
  status?: ConversationStatus | null;
  followUp?: ConversationFollowUp | null;
  channelInstanceId?: string | null;
  categoryId?: string | null;
  additionalCategoryIds?: string[] | null;
  caseTypeId?: string | null;
  assignedTo?: string | null;
  lastMessageAt?: string | null;
  createdAt?: string | null;
  originEmail?: string | null;
  originPhone?: string | null;
  tags?: string[] | null;
  customTags?: string[] | null;
};

export type ConversationDetails = ReplyCase & {
  summary?: string | null;
  transcription?: string | null;
  recording?: { primaryLinkUrl?: string | null } | null;
};

export type ConversationCatalogItem = {
  id: string;
  name?: string | null;
  code?: string | null;
  channelType?: ConversationChannel | null;
  enabled?: boolean | null;
};

export type ConversationView = { id: string; name: string; filters: ConversationFilters };
export type ConversationPage = { rows: ConversationRow[]; nextCursor: string | null; totalCount: number | null };
type RestEnvelope = { data?: Record<string, unknown>; pageInfo?: unknown; totalCount?: unknown };

export const CONVERSATION_PAGE_SIZE = 20;
export const CONVERSATION_SEARCH_LIMIT = 120;
export const CONVERSATION_VIEW_NAME_LIMIT = 80;
// Scan at most 240 candidates per click, independent of the 20 visible rows.
const TAG_BATCH_SIZE = 60;
const MAX_TAG_SCAN_PAGES = 240 / TAG_BATCH_SIZE;

export function isRecordUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function isOption<T extends string>(options: Record<T, string>, value: unknown): value is T {
  return typeof value === 'string' && Object.hasOwn(options, value);
}

export function normalizeConversationFilters(value: unknown): ConversationFilters {
  const candidate = asRecord(value) ?? {};
  const filters: ConversationFilters = {};
  if (isOption(conversationChannels, candidate.channel)) filters.channel = candidate.channel;
  if (isOption(conversationStatuses, candidate.status)) filters.status = candidate.status;
  if (isOption(conversationFollowUps, candidate.followUp)) filters.followUp = candidate.followUp;
  for (const field of ['channelInstanceId', 'caseTypeId', 'categoryId'] as const) {
    if (isRecordUuid(candidate[field])) filters[field] = candidate[field];
  }
  filters.sort = candidate.sort === 'oldest' ? 'oldest' : 'recent';
  for (const field of ['tag', 'customTag'] as const) {
    const tag = readTag(candidate[field]);
    if (tag) filters[field] = tag;
  }
  const search = typeof candidate.search === 'string'
    ? candidate.search.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, CONVERSATION_SEARCH_LIMIT)
    : '';
  if (search) filters.search = search;
  return filters;
}

export function buildConversationFilter(value: unknown): string | undefined {
  const filters = normalizeConversationFilters(value);
  const predicates: string[] = [];
  for (const field of ['channel', 'status', 'followUp', 'channelInstanceId', 'caseTypeId', 'categoryId'] as const) {
    if (filters[field]) predicates.push(`${field}[eq]:${JSON.stringify(filters[field])}`);
  }
  // Twenty supports containsAny for the predefined MULTI_SELECT values.
  // Free-form tags still need normalized, case-insensitive membership checks.
  if (filters.tag && Object.hasOwn(conversationTagLabels, filters.tag)) {
    predicates.push(`tags[containsAny]:[${filters.tag}]`);
  }
  if (filters.search) {
    // Twenty 2.50 strips the enclosing quotes without interpreting JSON escapes.
    const terms = filters.search.includes('"') && filters.search.includes("'")
      ? filters.search.split(/["']+/).map(term => term.trim()).filter(Boolean).slice(0, 6)
      : [filters.search];
    for (const term of terms) {
      const quote = term.includes('"') ? "'" : '"';
      const pattern = quote + '%' + term.replace(/[%_\\]/g, '\\$&') + '%' + quote;
      const fields = ['subject', 'originEmail', 'originPhone', 'summary'];
      predicates.push(`or(${fields.map(field => `${field}[ilike]:${pattern}`).join(',')})`);
    }
  }
  if (predicates.length > 1) return `and(${predicates.join(',')})`;
  return predicates[0];
}

async function loadRawConversationPage(
  client: RestApiClient, filters: ConversationFilters, cursor: string | undefined, limit: number, signal?: AbortSignal,
): Promise<ConversationPage> {
  signal?.throwIfAborted();
  const { sort } = filters;
  const filter = buildConversationFilter(filters);
  const direction = sort === 'oldest' ? 'AscNullsLast' : 'DescNullsLast';
  const result = await client.get<RestEnvelope>('/rest/supportCases', {
    signal,
    query: {
      fields: 'id,subject,channel,status,followUp,channelInstance,caseType,category,additionalCategoryIds,assignedTo,lastMessageAt,createdAt,originEmail,originPhone,tags,customTags',
      depth: 0,
      order_by: `lastMessageAt[${direction}],id[AscNullsLast]`,
      limit,
      ...(filter ? { filter } : {}),
      ...(cursor ? { starting_after: cursor } : {}),
    },
  });
  signal?.throwIfAborted();
  const rows = result.data?.supportCases;
  if (!Array.isArray(rows)) throw new Error('CONVERSATION_RESPONSE_INVALID');
  const pagination = asRecord(result.pageInfo) ?? asRecord(result.data?.pageInfo);
  const rawTotal = result.totalCount ?? result.data?.totalCount;
  const totalCount = typeof rawTotal === 'number' && Number.isFinite(rawTotal) ? rawTotal : null;
  const nextCursor = pagination?.hasNextPage === true ? pagination.endCursor : null;
  if ((pagination && typeof pagination.hasNextPage !== 'boolean') ||
      (pagination?.hasNextPage === true && (typeof nextCursor !== 'string' || !nextCursor || nextCursor === cursor)) ||
      rows.length > limit || (!pagination && rows.length >= limit)) throw new Error('CONVERSATION_CURSOR_INVALID');
  return { rows: rows as ConversationRow[], totalCount, nextCursor: typeof nextCursor === 'string' ? nextCursor : null };
}

function tagCursor(source: string | undefined, offset: number): string {
  return JSON.stringify([source ?? null, offset]);
}

function readTagCursor(cursor: string | undefined): [string | undefined, number] {
  if (!cursor) return [undefined, 0];
  const value: unknown = JSON.parse(cursor);
  if (!Array.isArray(value) || value.length !== 2 || (value[0] !== null && typeof value[0] !== 'string') ||
    !Number.isInteger(value[1]) || value[1] < 0 || value[1] >= TAG_BATCH_SIZE) {
    throw new Error('CONVERSATION_CURSOR_INVALID');
  }
  return [value[0] ?? undefined, value[1]];
}

export async function loadConversationPage(client: RestApiClient, filters: ConversationFilters, cursor?: string, signal?: AbortSignal): Promise<ConversationPage> {
  const normalized = normalizeConversationFilters(filters);
  const { tag, customTag, categoryId } = normalized;
  if (!categoryId && !customTag && (!tag || Object.hasOwn(conversationTagLabels, tag))) {
    return loadRawConversationPage(client, normalized, cursor, CONVERSATION_PAGE_SIZE, signal);
  }

  // Twenty 2.50 REST does not expose the same membership operators for all
  // array types. Apply them to each page after the scalar filters on the server.
  let [sourceCursor, offset] = readTagCursor(cursor);
  const seen = new Set<string>();
  const rows: ConversationRow[] = [];
  for (let scanned = 0; scanned < MAX_TAG_SCAN_PAGES; scanned++) {
    if (sourceCursor && seen.has(sourceCursor)) throw new Error('CONVERSATION_CURSOR_INVALID');
    if (sourceCursor) seen.add(sourceCursor);
    const page = await loadRawConversationPage(client, {...normalized,categoryId:undefined}, sourceCursor, TAG_BATCH_SIZE, signal);
    if (page.nextCursor && seen.has(page.nextCursor)) throw new Error('CONVERSATION_CURSOR_INVALID');
    for (let index = offset; index < page.rows.length; index++) {
      const row = page.rows[index];
      if (categoryId&&!categoryIds(row).includes(categoryId)) continue;
      if ((tag && !hasTag(row.tags, tag)) || (customTag && !hasTag(row.customTags, customTag))) continue;
      if (rows.length === CONVERSATION_PAGE_SIZE) return { rows, totalCount: null, nextCursor: tagCursor(sourceCursor, index) };
      rows.push(row);
    }
    if (!page.nextCursor) return { rows, totalCount: cursor ? null : rows.length, nextCursor: null };
    if (rows.length === CONVERSATION_PAGE_SIZE) return { rows, totalCount: null, nextCursor: tagCursor(page.nextCursor, 0) };
    sourceCursor = page.nextCursor;
    offset = 0;
  }
  return { rows, totalCount: null, nextCursor: tagCursor(sourceCursor, 0) };
}

export function loadConversationCatalog(client: RestApiClient, resource: 'supportChannels' | 'supportTypes' | 'supportCategories', signal?: AbortSignal) {
  const fields = resource === 'supportChannels' ? 'id,name,code,channelType' : resource === 'supportCategories' ? 'id,name,code,enabled' : 'id,name,code';
  return fetchAllRestRecords<ConversationCatalogItem>(client, resource, fields, undefined, signal);
}

export async function loadConversationDetails(
  client: Pick<RestApiClient, 'get'>, id: string, context: 'phone' | 'summary' | 'none', signal?: AbortSignal,
): Promise<ConversationDetails> {
  if (!isRecordUuid(id)) throw new Error('CONVERSATION_ID_INVALID');
  signal?.throwIfAborted();
  const fields = 'id,channel,originEmail,originPhone,subject,externalIdentity'
    + (context === 'phone' ? ',summary,transcription,recording' : context === 'summary' ? ',summary' : '');
  const path = '/rest/supportCases/' + id;
  let result: RestEnvelope;
  try {
    result = await client.get<RestEnvelope>(path, { query: { fields, depth: 0 }, signal });
  } catch (error) {
    // Twenty rejects a whole projection with HTTP 400 for one unreadable field.
    // Let it select only the current member's readable fields in that case.
    if (signal?.aborted || !error || typeof error !== 'object' || !('status' in error) || error.status !== 400) throw error;
    result = await client.get<RestEnvelope>(path, { query: { depth: 0 }, signal });
  }
  signal?.throwIfAborted();
  const record = asRecord(result.data?.supportCase);
  if (!record || record.id !== id) throw new Error('CONVERSATION_RESPONSE_INVALID');
  return record as ConversationDetails;
}

export function parseConversationView(value: unknown): ConversationView | null {
  const row = asRecord(value);
  if (!row || !isRecordUuid(row.id) || typeof row.viewName !== 'string' || typeof row.configJson !== 'string') return null;
  const name = row.viewName.trim();
  if (!name || name.length > CONVERSATION_VIEW_NAME_LIMIT || row.configJson.length > 2048) return null;
  try {
    const config = asRecord(JSON.parse(row.configJson));
    if (config?.version !== 1 || !asRecord(config.filters)) return null;
    return { id: row.id, name, filters: normalizeConversationFilters(config.filters) };
  } catch {
    return null;
  }
}

const viewFields = 'id,viewName,configJson';

export async function loadConversationView(client: Pick<RestApiClient, 'get'>, id: string, signal?: AbortSignal) {
  if (!isRecordUuid(id)) throw new Error('CONVERSATION_VIEW_ID_INVALID');
  const result = await client.get<RestEnvelope>('/rest/supportConversationViews/' + id, {
    query: { fields: viewFields, depth: 0 }, signal,
  });
  const view = parseConversationView(result.data?.supportConversationView);
  return view?.id === id ? view : null;
}

export async function loadConversationViews(client: RestApiClient, signal?: AbortSignal): Promise<ConversationView[]> {
  const records = await fetchAllRestRecords<unknown>(client, 'supportConversationViews', viewFields, undefined, signal);
  signal?.throwIfAborted();
  return parseConversationViews(records);
}

function parseConversationViews(records: unknown[]) {
  return records.flatMap(record => {
    const view = parseConversationView(record);
    return view ? [view] : [];
  }).sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
}

const inboxQuery = `query InboxCatalogs {
  supportChannels(first: 60, orderBy: [{ id: AscNullsLast }]) {
    edges { node { id name code channelType } } pageInfo { hasNextPage }
  }
  supportTypes(first: 60, orderBy: [{ id: AscNullsLast }]) {
    edges { node { id name code } } pageInfo { hasNextPage }
  }
  supportCategories(first: 60, orderBy: [{ id: AscNullsLast }]) {
    edges { node { id name code enabled } } pageInfo { hasNextPage }
  }
  supportConversationViews(first: 60, orderBy: [{ id: AscNullsLast }]) {
    edges { node { id viewName configJson } } pageInfo { hasNextPage }
  }
}`;

// Keep the list independent of these selectors. A single delegated GraphQL
// request handles small catalogs. Larger ones retain REST cursor validation.
export function loadInboxReferences(client: RestApiClient, signal: AbortSignal) {
  type Resource = 'supportChannels' | 'supportTypes' | 'supportCategories' | 'supportConversationViews';
  type Page = { edges: { node: unknown }[]; pageInfo: { hasNextPage: boolean } };
  type Response = { data?: Partial<Record<Resource, Page>>; errors?: unknown[] };
  const shared = client.post<Response>('/graphql', { query: inboxQuery }, { signal }).catch(error => {
    signal.throwIfAborted();
    // A role may lack one of the four objects in its GraphQL schema.
    if ([400, 403, 404, 422].includes(error?.status)) return undefined;
    throw error;
  });
  async function rows(resource: Resource) {
    const response = await shared;
    signal.throwIfAborted();
    const page = response?.data?.[resource];
    if (response?.errors?.length || page?.pageInfo?.hasNextPage !== false ||
        !Array.isArray(page.edges) || !page.edges.every(edge => isRecordUuid(asRecord(edge?.node)?.id))) return null;
    return page.edges.map(edge => edge.node);
  }
  async function catalog(resource: Exclude<Resource, 'supportConversationViews'>) {
    const records = await rows(resource);
    return records ? records as ConversationCatalogItem[] : loadConversationCatalog(client, resource, signal);
  }
  return {
    channels: catalog('supportChannels'),
    types: catalog('supportTypes'),
    categories: catalog('supportCategories'),
    views: rows('supportConversationViews').then(records =>
      records ? parseConversationViews(records) : loadConversationViews(client, signal)),
  };
}

export async function saveConversationView(client: RestApiClient, inputName: string, inputFilters: ConversationFilters, id?: string): Promise<ConversationView> {
  const name = inputName.trim();
  if (!name || name.length > CONVERSATION_VIEW_NAME_LIMIT) throw new Error('CONVERSATION_VIEW_NAME_INVALID');
  const filters = normalizeConversationFilters(inputFilters);
  const payload = { viewName: name, configJson: JSON.stringify({ version: 1, filters }) };
  if (id !== undefined) {
    if (!isRecordUuid(id)) throw new Error('CONVERSATION_VIEW_ID_INVALID');
    await client.patch('/rest/supportConversationViews/' + id, payload);
    return { id, name, filters };
  }
  const response = await client.post<RestEnvelope>('/rest/supportConversationViews', payload);
  const savedId = asRecord(response.data?.createSupportConversationView)?.id;
  if (!isRecordUuid(savedId)) throw new Error('CONVERSATION_VIEW_DID_NOT_SAVE');
  return { id: savedId, name, filters };
}

export async function updateConversationStatus(client: RestApiClient, id: string, status: ConversationStatus): Promise<void> {
  if (!isRecordUuid(id) || !isOption(conversationStatuses, status)) throw new Error('CONVERSATION_STATUS_INVALID');
  await client.patch('/rest/supportCases/' + id, { status });
}

export function activeConversationFilterKeys(filters:ConversationFilters):(Exclude<keyof ConversationFilters,'sort'>)[]{
  const normalized=normalizeConversationFilters(filters);
  const keys=['search','channel','channelInstanceId','caseTypeId','status','categoryId','followUp','tag','customTag'] as const;
  return keys.filter(key=>Boolean(normalized[key]));
}
