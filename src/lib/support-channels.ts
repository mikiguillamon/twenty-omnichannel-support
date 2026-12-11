import { t } from 'twenty-sdk/front-component';
import { RestApiClient } from 'twenty-client-sdk/rest';

export type ChannelType = 'EMAIL' | 'WHATSAPP' | 'INSTAGRAM' | 'TELEGRAM' | 'PHONE';
export type ChannelStatus = 'ACTIVE' | 'PAUSED' | 'DISABLED';
export type GroupingMode = 'THREAD' | 'MESSAGE' | 'HYBRID' | 'SESSION' | 'MANUAL';
export type AmbiguousAction = 'REVIEW' | 'NEW';

export type ChannelPolicy = {
  groupingMode: GroupingMode;
  continuationHours: number;
  reopenHours: number;
  semanticClassification: boolean;
  minClassificationConfidence: number;
  ambiguousAction: AmbiguousAction;
  autoCloseEnabled: boolean;
  autoCloseDays: number;
};

export type SupportChannel = {
  id: string; name?: string | null; code?: string | null;
  channelType?: ChannelType | null; provider?: string | null;
  externalIdentifier?: string | null; status?: ChannelStatus | null;
  health?: string | null;
} & Partial<ChannelPolicy>;

export function defaultPolicy(type: ChannelType): ChannelPolicy {
  return {
    groupingMode: type === 'EMAIL' ? 'THREAD' : 'HYBRID',
    continuationHours: 72,
    reopenHours: 48,
    semanticClassification: type !== 'EMAIL',
    minClassificationConfidence: 0.8,
    ambiguousAction: 'REVIEW',
    autoCloseEnabled: false,
    autoCloseDays: 7,
  };
}

export function effectivePolicy(channel: SupportChannel): ChannelPolicy {
  const defaults = defaultPolicy(channel.channelType ?? 'EMAIL');
  return {
    groupingMode: channel.groupingMode ?? defaults.groupingMode,
    continuationHours: channel.continuationHours ?? defaults.continuationHours,
    reopenHours: channel.reopenHours ?? defaults.reopenHours,
    semanticClassification: channel.semanticClassification ?? defaults.semanticClassification,
    minClassificationConfidence: channel.minClassificationConfidence ?? defaults.minClassificationConfidence,
    ambiguousAction: channel.ambiguousAction ?? defaults.ambiguousAction,
    autoCloseEnabled: channel.autoCloseEnabled ?? defaults.autoCloseEnabled,
    autoCloseDays: channel.autoCloseDays ?? defaults.autoCloseDays,
  };
}

export function validatePolicy(value: ChannelPolicy, type: ChannelType): string | null {
  const modes: GroupingMode[] = ['THREAD', 'MESSAGE', 'HYBRID', 'SESSION', 'MANUAL'];
  if (!modes.includes(value.groupingMode)) return t('Select a valid strategy.');
  if (type !== 'EMAIL' && value.groupingMode === 'THREAD')
    return t('Thread grouping requires a provider that supplies thread identifiers, such as email.');
  if (type === 'EMAIL' && ['SESSION', 'HYBRID'].includes(value.groupingMode))
    return t('For email, use thread, message or manual review.');
  if (!Number.isInteger(value.continuationHours) || value.continuationHours < 1 || value.continuationHours > 8760)
    return t('The continuity window must be between 1 and 8,760 hours.');
  if (!Number.isInteger(value.reopenHours) || value.reopenHours < 0 || value.reopenHours > 8760)
    return t('The reopening window must be between 0 and 8,760 hours.');
  if (!Number.isFinite(value.minClassificationConfidence) ||
    value.minClassificationConfidence < 0.5 || value.minClassificationConfidence > 1)
    return t('Confidence must be between 0.50 and 1.');
  if (!['REVIEW','NEW'].includes(value.ambiguousAction)) return t('Choose what to do when a match is ambiguous.');
  if (!Number.isInteger(value.autoCloseDays) || value.autoCloseDays < 1 || value.autoCloseDays > 365)
    return t('The inactivity timeout must be between 1 and 365 days.');
  return null;
}

export function normalizeCode(name: string): string {
  return name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64).replace(/-$/g, '');
}
export function isValidCode(code: string): boolean {
  return /^[a-z0-9][a-z0-9-]{2,63}$/.test(code);
}

export async function getChannels(): Promise<SupportChannel[]> {
  const raw: unknown = await new RestApiClient().get('/rest/supportChannels', {query:{limit:100}});
  if (!raw || typeof raw !== 'object') throw Error('Invalid channel API response');
  const root=raw as Record<string,unknown>;
  const data=root.data && typeof root.data==='object' ? root.data as Record<string,unknown> : root;
  const value=data.supportChannels ?? data.records;
  const records=Array.isArray(value) ? value :
    value && typeof value==='object' && Array.isArray((value as Record<string,unknown>).edges) ?
      ((value as {edges:Array<{node:unknown}>}).edges.map(edge=>edge.node)) : null;
  if (!records) throw Error('Channel records missing in API response');
  return records.filter((r):r is SupportChannel=>!!r && typeof r==='object' && typeof (r as Record<string,unknown>).id==='string');
}
export async function addChannel(input: {
  name:string; code:string; channelType:ChannelType;
  provider:string; externalIdentifier:string;
}):Promise<void> {
  await new RestApiClient().post('/rest/supportChannels',{
    ...input, ...defaultPolicy(input.channelType), status:'DISABLED', health:'UNKNOWN',
  });
}
export async function updateChannelStatus(id:string,status:ChannelStatus):Promise<void> {
  await new RestApiClient().patch('/rest/supportChannels/'+encodeURIComponent(id),{status});
}
export async function updateChannelPolicy(id:string, channelType:ChannelType, policy:ChannelPolicy):Promise<void> {
  const error = validatePolicy(policy, channelType);
  if (error) throw Error(error);
  await new RestApiClient().patch('/rest/supportChannels/'+encodeURIComponent(id), policy);
}

/**
 * Permanently remove a disabled channel, without deleting its conversations.
 *
 * The two incoming relations (from cases and external identities) use SET_NULL.
 * The browser-side client acts as the current user, so Twenty enforces that
 * user's Destroy permission for the Channel object.
 */
export async function destroyDisabledChannel(id: string, expectedCode: string | null): Promise<void> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error('CHANNEL_INVALID_ID');
  }
  const client = new RestApiClient();
  const path = '/rest/supportChannels/' + encodeURIComponent(id);
  // A card can be stale: check the exact record just before issuing DELETE.
  const response: unknown = await client.get(path, { query: { fields: 'id,code,status' } });
  if (!response || typeof response !== 'object') throw new Error('CHANNEL_READ_FAILED');
  const root = response as Record<string, unknown>;
  const data = root.data && typeof root.data === 'object'
    ? root.data as Record<string, unknown> : root;
  const value = data.supportChannel ?? data.record ?? data;
  if (!value || typeof value !== 'object') throw new Error('CHANNEL_READ_FAILED');
  const channel = value as Record<string, unknown>;
  if (channel.id !== id || (channel.code ?? null) !== expectedCode) {
    throw new Error('CHANNEL_CHANGED');
  }
  if (channel.status !== 'DISABLED') throw new Error('CHANNEL_NOT_DISABLED');
  // Hard delete releases the unique code, whereas soft delete keeps it taken.
  // Cases, messages and external identities must never be deleted here.
  await client.delete(path, { query: { soft_delete: 'false' } });
}

export function filterChannels(rows:readonly SupportChannel[],filters:{query:string;status:string;type:string}):SupportChannel[]{
  const normalize=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const query=normalize(filters.query);
  return rows.filter(row=>(filters.status==='all'||row.status===filters.status)&&(filters.type==='all'||row.channelType===filters.type)&&(!query||normalize([row.name,row.code,row.provider,row.externalIdentifier].filter(Boolean).join(' ')).includes(query)));
}
export function channelStatusCounts(rows:readonly SupportChannel[]){
  const active=rows.filter(row=>row.status==='ACTIVE').length,paused=rows.filter(row=>row.status==='PAUSED').length,disabled=rows.filter(row=>row.status==='DISABLED').length;
  return {total:rows.length,active,paused,disabled,unknown:rows.length-active-paused-disabled};
}
export function isChannelActivationConfirmed(confirmedId:string|null,channelId:string):boolean{
  return Boolean(channelId&&confirmedId===channelId);
}
export function channelPolicyChanged(initial:ChannelPolicy|null,draft:ChannelPolicy|null):boolean{
  return Boolean(initial&&draft&&Object.keys(initial).some(key=>initial[key as keyof ChannelPolicy]!==draft[key as keyof ChannelPolicy]));
}
