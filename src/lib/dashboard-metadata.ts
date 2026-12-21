import { t } from 'twenty-sdk/front-component';
import { MetadataApiClient } from 'twenty-client-sdk/metadata';
import { IDS } from '../constants/ids.ts';
import { conversationChannels, conversationFollowUps, conversationStatuses, conversationTagLabels } from './conversation-inbox.ts';
import { SOURCES, isDashboardField, isSource, type Source } from './dashboard-model.ts';

export type DashboardFieldKind = 'text' | 'select' | 'array' | 'boolean' | 'number' | 'rating' | 'date' | 'dateTime' | 'relation' | 'name' | 'composite';
type Option = { value: string; label: string };
export type DashboardField = {
  key: string;
  label: string;
  kind: DashboardFieldKind;
  column: string;
  options?: Option[];
  property?: string;
  /** Original metadata type; absent in the conservative built-in fallback. */
  metadataType?: string;
};
export type DashboardSource = {
  key: Source;
  label: string;
  singular?: string;
  labelField?: string;
  fields: ReadonlyMap<string, DashboardField>;
};
export type DashboardCatalog = ReadonlyMap<Source, DashboardSource>;
type MetadataField = {
  id: string;
  name: string;
  label: string;
  isActive?: boolean | null;
  type: string;
  options?: unknown;
  relation?: { type: string } | null;
};
type MetadataObject = {
  id: string;
  namePlural: string;
  nameSingular?: string;
  labelPlural: string;
  isActive: boolean;
  isSystem: boolean;
  labelIdentifierFieldMetadataId?: string | null;
  fieldsList: MetadataField[];
};

const builtinLabels: Readonly<Record<string, string>> = {
  id: 'Identificador', createdAt: 'Created', firstMessageAt: 'First message', lastMessageAt: 'Last message',
  resolvedAt: 'Resolution', escalatedAt: 'Escalated', followUpAt: 'Follow-up date', channel: 'Channel', status: 'Status',
  resolution: 'Resolution', automation: 'Automation', technicalStatus: 'Technical status', followUp: 'Follow-up',
  language: 'Language', categoryId: 'Category', caseTypeId: 'Type', assignedTo: 'Assigned to', responseCount: 'Responses',
  tags: 'Tags', customTags: 'Custom tags', scopeTags: 'Scope', occurredAt: 'Message date',
  sentAt: 'Sent', deliveredAt: 'Delivered', direction: 'Direction', senderType: 'Sender', deliveryStatus: 'Delivery',
  replyDecision: 'Decision', provider: 'Provider', botConfidence: 'Bot confidence', reviewedAt: 'Evaluation date',
  verdict: 'Verdict', targetScope: 'Evaluation scope', followupStatus: 'Follow-up', reviewer: 'Reviewer',
  score: 'Score', channelType: 'Channel type', health: 'Technical status', lastEventAt: 'Last event',
  lastErrorAt: 'Last error', publishedAt: 'Publication', lastSyncedAt: 'Last synced', revision: 'Revision',
};

const conversationOptions = new Map(Object.entries({
  channel: conversationChannels, status: conversationStatuses, followUp: conversationFollowUps, tags: conversationTagLabels,
  automation: { PENDING: 'Pending', FULL: 'Full', PARTIAL: 'Partial', NONE: 'None' },
}).map(([name, labels]) => [name, Object.entries(labels).map(([value, label]) => ({ value, label }))]));

export const builtinDashboardCatalog: DashboardCatalog = new Map(
  Object.entries(SOURCES).map(([key, definition]) => {
    const entries = new Map<string, DashboardField>();
    for (const name of definition.dimensions) {
      const column = name === 'categoryId' ? 'category' : name === 'caseTypeId' ? 'caseType' : name;
      const options = key === 'supportCases' ? conversationOptions.get(name) : undefined;
      const kind = column !== name ? 'relation' : name === 'tags' || name === 'customTags' || name === 'scopeTags' ? 'array' : options ? 'select' : 'text';
      entries.set(name, { key: name, column, kind, label: builtinLabels[name] ?? name, options });
    }
    for (const name of definition.numeric) entries.set(name, { key: name, column: name, label: builtinLabels[name] ?? name, kind: 'number' });
    for (const name of definition.dates) entries.set(name, { key: name, column: name, label: builtinLabels[name] ?? name, kind: 'dateTime' });
    return [key, { key, label: definition.label, fields: entries }];
  }),
);

export function localizeDashboardCatalog(catalog: DashboardCatalog): DashboardCatalog {
  function label(message: string, context: string) {
    const translation = t({ message, context });
    return translation === message ? t(message) : translation;
  }

  return new Map([...catalog].map(([key, source]) => {
    if (!Object.hasOwn(SOURCES, key)) return [key, source];
    return [key, {
      ...source,
      label: label(source.label, 'objectMetadata.labelPlural'),
      fields: new Map([...source.fields].map(([fieldKey, field]) => [fieldKey, {
        ...field,
        label: label(field.label, 'fieldMetadata.label'),
        options: field.options?.map(option => ({ ...option, label: t(option.label) })),
      }])),
    }];
  }));
}

const isSecretField = (name: string): boolean =>
  /(?:password|secret|credential|apiKey|accessToken|refreshToken|updateToken|webhook|callbackUrl|resumeUrl|configJson|authorization)/i.test(name);
const configSources = new Set(['supportSettings', 'supportDashboards', 'supportConversationViews']);

function optionsFrom(input: unknown): Option[] | undefined {
  if (!Array.isArray(input)) return undefined;
  return input.flatMap(entry => entry && typeof entry.value === 'string' && typeof entry.label === 'string'
    ? [{ value: entry.value, label: entry.label }] : []);
}

const simpleKinds = new Map<string, DashboardFieldKind>([
  ['TEXT','text'], ['SELECT','select'], ['RATING','rating'], ['ARRAY','array'], ['MULTI_SELECT','array'],
  ['DATE','date'], ['DATE_TIME','dateTime'], ['BOOLEAN','boolean'], ['NUMBER','number'], ['NUMERIC','number'],
  ['FULL_NAME','name'], ['UUID','text'],
]);
const compoundFields = new Map<string, Array<[string, string]>>([
  ['CURRENCY', [['currencyCode','Currency']]],
  ['ADDRESS', [['addressCity','City'], ['addressState','State or province'], ['addressCountry','Country'], ['addressPostcode','Postal code']]],
]);

function fromMetadata(field: MetadataField, source: string): DashboardField[] {
  const { name, label, type } = field;
  if (field.isActive === false || !isDashboardField(name) || name.includes('.') || isSecretField(name)) return [];
  if (type === 'RELATION' && field.relation?.type === 'MANY_TO_ONE') {
    return [{ key: name + 'Id', column: name, label, kind: 'relation' }];
  }
  const simpleKind = simpleKinds.get(type);
  if (simpleKind) {
    const options = optionsFrom(field.options) ?? [];
    const fallback = source === 'supportCases' ? conversationOptions.get(name) : undefined;
    const missing = fallback?.filter(option => !options.some(item => item.value === option.value)) ?? [];
    return [{ key: name, column: name, label, kind: simpleKind, options: [...options, ...missing], metadataType: type }];
  }
  return compoundFields.get(type)?.map(([property, component]) => ({
    key: name + '.' + property, column: name, label: label + ' · ' + t(component), kind: 'composite', property,
  })) ?? [];
}

function readDashboardSource(object: MetadataObject, restricted: unknown): DashboardSource | null {
  if (!object.isActive || object.isSystem || !isSource(object.namePlural) || configSources.has(object.namePlural) || !Array.isArray(object.fieldsList)) return null;
  const denials = restricted && typeof restricted === 'object'
    ? restricted as Record<string, { canRead?: boolean } | undefined> : {};
  const visible = object.fieldsList.filter(field => denials[field.id]?.canRead !== false);
  if (!visible.some(field => field.name === 'id' && field.isActive !== false)) return null;
  const entries = visible.filter(field => field.name !== 'id').flatMap(field => fromMetadata(field, object.namePlural));
  const preferred = visible.find(field => field.id === object.labelIdentifierFieldMetadataId)?.name;
  entries.sort((a,b) => Number(b.key === preferred) - Number(a.key === preferred) || a.label.localeCompare(b.label, 'es'));
  return { key: object.namePlural, label: object.labelPlural, ...(isSource(object.nameSingular)?{singular:object.nameSingular}:{}), ...(preferred&&entries.some(field=>field.key===preferred)?{labelField:preferred}:{}), fields: new Map(entries.map(field => [field.key, field])) };
}

/** The current user's field and object permissions come from Twenty. Data reads still use the delegated REST token. */
export async function loadDashboardCatalog(
  client?: Pick<MetadataApiClient, 'query'>,
  { sources, signal }: { sources?: Promise<ReadonlySet<Source>>; signal?: AbortSignal } = {},
): Promise<DashboardCatalog> {
  const api = client ?? new MetadataApiClient({ signal });
  const catalog = new Map<Source, DashboardSource>();
  const permissions = new Map<string, unknown>();
  const visitedCursors = new Set<string>();
  let after: string | undefined;
  let pending: Set<Source> | undefined;
  // Start concurrently with the definition. The standard dashboard uses
  // these three objects. Studio always needs the entire catalog.
  let scoped = Boolean(sources);
  let first = true;
  for (;;) {
    signal?.throwIfAborted();
    const response = await api.query({
      ...(first ? { currentUser: { currentUserWorkspace: { objectPermissions: {
        objectMetadataId: true, canReadObjectRecords: true, restrictedFields: true,
      } } } } as const : {}),
      objects: {
        __args: { filter: {
          isActive: { is: true }, isSystem: { is: false },
          ...(scoped ? { universalIdentifier: { in: [IDS.CASE_OBJECT, IDS.MESSAGE_OBJECT, IDS.EVALUATION_OBJECT] } } : {}),
        }, paging: { first: 60, after } },
        edges: { node: {
          id: true, isActive: true, isSystem: true, namePlural: true, nameSingular: true, labelPlural: true, labelIdentifierFieldMetadataId: true,
          fieldsList: { id: true, name: true, label: true, type: true, isActive: true, options: true, relation: { type: true } },
        } },
        pageInfo: { hasNextPage: true, endCursor: true },
      },
    });
    if (!pending && sources) pending = new Set(await sources);
    signal?.throwIfAborted();
    if (first) {
      first = false;
      const rows = response.currentUser?.currentUserWorkspace?.objectPermissions;
      if (!Array.isArray(rows)) throw Error('DASHBOARD_PERMISSIONS_UNAVAILABLE');
      for (const row of rows) if (row.canReadObjectRecords === true) permissions.set(row.objectMetadataId, row.restrictedFields);
    }
    for (const { node } of response.objects.edges) {
      if (pending && !pending.delete(node.namePlural)) continue;
      if (!permissions.has(node.id)) continue;
      const source = readDashboardSource(node, permissions.get(node.id));
      if (source) catalog.set(source.key, source);
    }
    if (pending?.size === 0) return catalog;
    if (!response.objects.pageInfo.hasNextPage) {
      if (!scoped) return catalog;
      // Custom sources use the regular paginated lookup. Already resolved
      // objects (including denied ones) cannot be reintroduced.
      scoped = false;
      after = undefined;
      visitedCursors.clear();
      continue;
    }
    const next = response.objects.pageInfo.endCursor;
    if (typeof next !== 'string' || !next || visitedCursors.has(next)) throw Error('DASHBOARD_METADATA_CURSOR');
    visitedCursors.add(next);
    after = next;
  }
}

export const fieldLabel = (source: DashboardSource | undefined, key: string): string =>
  source?.fields.get(key)?.label ?? t(builtinLabels[key] ?? key);

export function fieldOptions(field: DashboardField | undefined): Option[] {
  if (field?.kind === 'boolean') return [{ value: 'true', label: t('Yes') }, { value: 'false', label: t('No') }];
  return field?.options ?? [];
}

export function displayDashboardValue(field: DashboardField | undefined, value: string): string {
  return fieldOptions(field).find(option => option.value === value)?.label ?? value;
}
