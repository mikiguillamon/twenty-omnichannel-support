import { RestApiClient } from 'twenty-client-sdk/rest';
import { DASHBOARD_PREFIX, newId, normalizeDashboard, type Dashboard, type StoredDashboard } from './dashboard-model.ts';
import { isDashboardId } from './dashboard-links.ts';
import { fetchAllRestRecords } from './rest-collections.ts';

// Keep old settings untouched for rollback, but do not grant their administrative
// read permission to regular members just so they can render a dashboard.
type LegacySetting = {id:string;key:string;valueText:string|null;enabled?:boolean};
type DashboardRecord = {id:string;dashboardKey:string;configJson:string|null;enabled?:boolean};

const keyFor=(id:string)=>DASHBOARD_PREFIX+id;

const MAX_STORED_CONFIG_LENGTH = 45_000;
// Includes the version envelope and indentation in historical clipboard exports.
export const MAX_DASHBOARD_IMPORT_LENGTH = 256 * 1024;

function storedConfigJson(dashboard: Dashboard): string {
  const json = JSON.stringify(dashboard);
  if (json.length > MAX_STORED_CONFIG_LENGTH) throw Error('DASHBOARD_CONFIG_TOO_LARGE');
  return json;
}

function readDedicated(client: RestApiClient, key?:string, signal?:AbortSignal): Promise<DashboardRecord[]> {
  return fetchAllRestRecords<DashboardRecord>(client, 'supportDashboards', 'id,dashboardKey,configJson,enabled',
    key ? 'dashboardKey[eq]:' + JSON.stringify(key) : 'dashboardKey[startsWith]:' + JSON.stringify(DASHBOARD_PREFIX),signal);
}

function readLegacy(client: RestApiClient, signal?:AbortSignal): Promise<LegacySetting[]> {
  return fetchAllRestRecords<LegacySetting>(client, 'supportSettings', 'id,key,valueText,enabled',
    'key[startsWith]:' + JSON.stringify(DASHBOARD_PREFIX),signal);
}

function parseDashboard(key:string,value:unknown):Dashboard|null {
  if(typeof value!=='string'||!key.startsWith(DASHBOARD_PREFIX))return null;
  try {
    const dashboard=normalizeDashboard(JSON.parse(value));
    return keyFor(dashboard.id)===key?dashboard:null;
  }catch{/* Ignore invalid or unsupported historical JSON without deleting it. */}
  return null;
}

export async function loadDashboards(client:RestApiClient=new RestApiClient(),
  {includeLegacy=true, dashboardId, signal}: {includeLegacy?:boolean; dashboardId?:string; signal?:AbortSignal} = {}):Promise<StoredDashboard[]> {
  if(dashboardId!==undefined&&!isDashboardId(dashboardId))return [];
  const requestedKey=dashboardId?keyFor(dashboardId):undefined;
  // Only Studio lists legacy definitions. Both reads are independent, but
  // dedicated rows must be processed first to mask archived legacy entries.
  const [rows,legacy]=await Promise.all([
    readDedicated(client,requestedKey,signal),
    includeLegacy&&!requestedKey?readLegacy(client,signal).catch(()=>[]):[],
  ]);
  // Dedicated records are the authoritative source, including archived records
  // that must mask (not resurrect) corresponding legacy settings.
  const seen=new Set<string>();
  const dashboards:StoredDashboard[]=[];
  for(const row of rows) {
    if(typeof row.dashboardKey!=='string'||!row.dashboardKey.startsWith(DASHBOARD_PREFIX))continue;
    if(requestedKey&&row.dashboardKey!==requestedKey)continue;
    seen.add(row.dashboardKey);
    if(row.enabled===false)continue;
    const dashboard=parseDashboard(row.dashboardKey,row.configJson);
    if(dashboard)dashboards.push({settingId:row.id,dashboard,storage:'dedicated'});
  }
  for(const row of legacy){
    if(!row.key?.startsWith(DASHBOARD_PREFIX)||seen.has(row.key)||row.enabled===false)continue;
    const dashboard=parseDashboard(row.key,row.valueText);
    if(dashboard)dashboards.push({settingId:row.id,dashboard,storage:'legacy'});
  }
  return dashboards.sort((a,b)=>Number(b.dashboard.isDefault)-Number(a.dashboard.isDefault)||
    a.dashboard.title.localeCompare(b.dashboard.title));
}

export async function persistDashboard(client:RestApiClient,dashboard:Dashboard,recordId:string|null):Promise<string>{
  const normalized=normalizeDashboard({...dashboard,updatedAt:new Date().toISOString()});
  const configJson=storedConfigJson(normalized);
  if(recordId){
    await client.patch('/rest/supportDashboards/'+encodeURIComponent(recordId),{configJson});
    return recordId;
  }
  const dashboardKey=keyFor(normalized.id);
  try {
    const response:unknown=await client.post('/rest/supportDashboards',{dashboardKey,configJson,enabled:true});
    const root=response&&typeof response==='object'?response as Record<string,unknown>:{};
    const data=root.data&&typeof root.data==='object'?root.data as Record<string,unknown>:root;
    const row=data.createSupportDashboard as {id?:unknown}|undefined;
    if(typeof row?.id!=='string')throw Error('DASHBOARD_SAVE_RESPONSE');
    return row.id;
  } catch (error) {
    const status=error&&typeof error==='object'&&'status' in error?error.status:undefined;
    if(typeof status==='number'&&status<500&&status!==408)throw error;
    // A disconnected request can already have committed. Confirm the exact submitted
    // bytes, including its timestamp, through the same client's object permissions.
    const records=await fetchAllRestRecords<DashboardRecord>(client,'supportDashboards','id,dashboardKey,configJson,enabled',
      'dashboardKey[eq]:'+JSON.stringify(dashboardKey)).catch(()=>[]);
    const [row]=records;
    if(records.length===1&&row.dashboardKey===dashboardKey&&row.enabled===true&&row.configJson===configJson&&typeof row.id==='string')return row.id;
    throw error;
  }
}

export function previousDefaultDashboards(dashboard:Dashboard, stored:readonly StoredDashboard[]):StoredDashboard[] {
  if(!dashboard.isDefault)return [];
  return stored.filter(row=>row.dashboard.id!==dashboard.id&&row.dashboard.isDefault&&row.settingId);
}

export async function saveDashboardWithDefaults(client:RestApiClient, dashboard:Dashboard, stored:readonly StoredDashboard[],
  onConfirmed:(entry:StoredDashboard)=>void):Promise<void> {
  async function write(next:Dashboard,previous:StoredDashboard|undefined) {
    const id=await persistDashboard(client,next,previous?.storage==='dedicated'?previous.settingId:null);
    onConfirmed({settingId:id,storage:'dedicated',dashboard:next});
  }
  await write(dashboard,stored.find(row=>row.dashboard.id===dashboard.id));
  for(const row of previousDefaultDashboards(dashboard,stored))await write({...row.dashboard,isDefault:false},row);
}

export async function removeDashboard(client:RestApiClient,recordId:string):Promise<void>{
  // Soft archive retains the stable unique key and masks any legacy copy.
  await client.patch('/rest/supportDashboards/'+encodeURIComponent(recordId),{enabled:false});
}

/**
 * Admin-only, explicit and idempotent migration. Copies valid legacy records
 * into the separately permissioned dashboard object without deleting or
 * modifying any old supportSetting; unique keys prevent duplicate copies.
 * Re-running safely skips dashboards already migrated or archived.
 */
export async function migrateLegacyDashboards(client:RestApiClient=new RestApiClient()):Promise<number> {
  const dedicated=await readDedicated(client);
  const existing=new Set(dedicated.map(row=>row.dashboardKey));
  const legacy=await readLegacy(client);
  let copied=0;
  for(const row of legacy){
    if(!row.key?.startsWith(DASHBOARD_PREFIX)||row.enabled===false||existing.has(row.key))continue;
    const dashboard=parseDashboard(row.key,row.valueText);
    if(!dashboard)continue;
    await persistDashboard(client,dashboard,null);
    existing.add(row.key);
    copied++;
  }
  return copied;
}

export function importDashboard(json:string):Dashboard{
  if(json.length>MAX_DASHBOARD_IMPORT_LENGTH)throw Error('DASHBOARD_IMPORT_TOO_LARGE');
  const raw:unknown=JSON.parse(json);
  const entry=raw&&typeof raw==='object'?raw as Record<string,unknown>:{};
  if(entry.schemaVersion!==2&&entry.schemaVersion!==3)throw Error('DASHBOARD_IMPORT_VERSION');
  const dashboard=normalizeDashboard(entry.dashboard);
  storedConfigJson(dashboard);
  return {...dashboard,id:newId(),isDefault:false,title:dashboard.title+' (importado)'};
}
export function exportDashboard(dashboard:Dashboard, {compact=false} = {}):string {
  const normalized=normalizeDashboard(dashboard);
  storedConfigJson(normalized);
  const schemaVersion=normalized.widgets.some(widget=>widget.position)?3:2;
  return JSON.stringify({schemaVersion,dashboard:normalized},null,compact?undefined:2);
}
