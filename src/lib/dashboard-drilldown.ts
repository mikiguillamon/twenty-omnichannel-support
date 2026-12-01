import type { RestApiClient } from 'twenty-client-sdk/rest';
import { fetchWorkspaceDataset, fetchWorkspaceRecordPage, filtered, getRange, workspaceWidgetFields, type RecordData } from './dashboard-analytics.ts';
import { nativeRecordFilter } from './dashboard-native-analytics.ts';
import { displayDashboardValue, type DashboardSource } from './dashboard-metadata.ts';
import type { DashboardWidget, Period } from './dashboard-model.ts';

export type DrilldownRequest={dashboardId:string;widget:DashboardWidget;period:Period;now:Date};
export type DrilldownPage={rows:RecordData[];next:string|null;total:number|null;offset:number;columns:string[]};
const LOCAL_PAGE=60;
export function drilldownColumns(source:DashboardSource,widget:DashboardWidget):string[]{
  return [...new Set([source.labelField,widget.dateField,widget.groupBy,widget.valueField,widget.ratioField,...workspaceWidgetFields(widget)]
    .filter((key):key is string=>Boolean(key)&&source.fields.has(key!)))].slice(0,5);
}
export function drilldownCell(source:DashboardSource,key:string,value:unknown):string{
  if(value===null||value===undefined||value==='')return '—';
  if(Array.isArray(value))return value.filter(item=>typeof item==='string'||typeof item==='number'||typeof item==='boolean').map(item=>displayDashboardValue(source.fields.get(key),String(item))).join(', ')||'—';
  if(typeof value==='string'||typeof value==='number'||typeof value==='boolean')return displayDashboardValue(source.fields.get(key),String(value));
  return '—';
}
export async function loadDrilldown(source:DashboardSource,request:DrilldownRequest,api:RestApiClient,cursor:string|null,offset:number,signal:{cancelled:boolean}):Promise<DrilldownPage>{
  const {widget,period,now}=request;
  if(source.key!==widget.source||workspaceWidgetFields(widget).some(key=>!source.fields.has(key)))throw Error('DASHBOARD_FIELD_UNAVAILABLE');
  const columns=drilldownColumns(source,widget);
  const keys=[...new Set([...columns,...workspaceWidgetFields(widget)])];
  const range=getRange(widget.periodOverride??period,now);
  const filter=nativeRecordFilter(source,widget,period,now);
  if(signal.cancelled)throw Error('DASHBOARD_CANCELLED');
  if(filter!==null){
    const page=await fetchWorkspaceRecordPage(source,keys,api,filter,cursor??undefined);
    if(signal.cancelled)throw Error('DASHBOARD_CANCELLED');
    // Never display a broader server response when the filter semantics differ.
    if(filtered(page.rows,widget,range).length!==page.rows.length)throw Error('DASHBOARD_DRILLDOWN_MISMATCH');
    if(page.total!==null&&(page.total<offset+page.rows.length||(!page.cursor&&page.total!==offset+page.rows.length)))throw Error('DASHBOARD_DRILLDOWN_CHANGED');
    if(page.cursor&&!page.rows.length)throw Error('DASHBOARD_DRILLDOWN_CHANGED');
    return {rows:page.rows,next:page.cursor,total:page.total,offset,columns};
  }
  const dataset=await fetchWorkspaceDataset(source,keys,api,signal);
  if(!dataset.complete)throw Error('DASHBOARD_DRILLDOWN_LIMIT');
  const rows=filtered(dataset.rows,widget,range);
  if(cursor!==null&&cursor!==String(offset))throw Error('DASHBOARD_DRILLDOWN_CHANGED');
  return {rows:rows.slice(offset,offset+LOCAL_PAGE),next:offset+LOCAL_PAGE<rows.length?String(offset+LOCAL_PAGE):null,total:rows.length,offset,columns};
}
