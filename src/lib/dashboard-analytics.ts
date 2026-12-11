import { t } from 'twenty-sdk/front-component';
import { analysisFields, defaultAnalysisQuery } from './dashboard-advanced-config.ts';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { fieldsFor, isBuiltinSource, isDataWidget, type DashboardWidget, type Period, type Source } from './dashboard-model.ts';
import { builtinDashboardCatalog, displayDashboardValue, type DashboardField, type DashboardSource } from './dashboard-metadata.ts';
import { hasTag, stringTags, tagKey } from './tag-values.ts';

export type RecordData = Record<string,unknown>;
export type Dataset = {rows:RecordData[];complete:boolean;total:number;fields?: ReadonlyMap<string,DashboardField>};
export type Point = {name:string;value:number|null};
export type Summary = {value:number|null;points:Point[];previous:number|null;complete:boolean;total:number;overlappingGroups:boolean;groupValues?:string[];previousPoints?:Point[]};
const PAGE_SIZE=60;
const MAX_RECORDS=3000;

function responseCollection(response:unknown,resource:string):{rows:RecordData[];cursor:string|null;total:number|null}{
  if(!response||typeof response!=='object')throw Error('DASHBOARD_REST_INVALID');
  const root=response as Record<string,unknown>;
  const data=root.data&&typeof root.data==='object'?root.data as Record<string,unknown>:root;
  const rows=data[resource];
  if(!Array.isArray(rows))throw Error('DASHBOARD_REST_COLLECTION');
  const page=(root.pageInfo??data.pageInfo) as {hasNextPage?:boolean;endCursor?:string}|undefined;
  const count=root.totalCount??data.totalCount;
  const total=typeof count==='number'&&Number.isSafeInteger(count)&&count>=0?count:null;
  if(page&&page.hasNextPage===true&&!page.endCursor)throw Error('DASHBOARD_REST_CURSOR');
  if(!page&&rows.length===PAGE_SIZE)throw Error('DASHBOARD_REST_CURSOR');
  return {rows:rows as RecordData[],cursor:page?.hasNextPage?page.endCursor??null:null,total};
}
async function fetchRecords(source:Source,columns:string[],api:RestApiClient,signal?:{cancelled:boolean}):Promise<Dataset>{
  const records=new Map<string, RecordData>();
  const seenCursors=new Set<string>();
  let cursor:string|null=null,total=0;
  for(let index=0;index<MAX_RECORDS/PAGE_SIZE;index++){
    if(signal?.cancelled)throw Error('DASHBOARD_CANCELLED');
    const query:Record<string,string|number>={fields:columns.join(','),limit:PAGE_SIZE,depth:0,order_by:'id[AscNullsLast]'};
    if(cursor)query.starting_after=cursor;
    const response:unknown=await api.get('/rest/'+source,{query});
    const page=responseCollection(response,source);
    for (const row of page.rows) {
      if (!row || typeof row.id!=='string' || !row.id) throw Error('DASHBOARD_REST_RECORD_ID');
      records.set(row.id,row);
    }
    total=Math.max(total,page.total??0);
    cursor=page.cursor;
    if(!cursor)break;
    if(seenCursors.has(cursor))throw Error('DASHBOARD_REST_CURSOR_LOOP');
    seenCursors.add(cursor);
  }
  return {rows:[...records.values()],complete:!cursor&&total<=records.size,total:Math.max(total,records.size)};
}

export function fetchDataset(source:Source,api:RestApiClient,signal?:{cancelled:boolean}):Promise<Dataset>{
  if(!isBuiltinSource(source))return Promise.reject(Error('DASHBOARD_SOURCE_UNAVAILABLE'));
  return fetchRecords(source,[...fieldsFor(source,'fields')],api,signal);
}

export function workspaceWidgetFields(widget: DashboardWidget): string[] {
  if (!isDataWidget(widget.kind)) return [];
  if(widget.kind==='analysis')return [...new Set([widget.dateField,...analysisFields(widget.query??defaultAnalysisQuery()),...widget.filters.map(filter=>filter.field)].filter(Boolean))];
  if(widget.kind==='answers')return [...new Set([widget.dateField,widget.groupBy,...widget.filters.map(filter=>filter.field)].filter(Boolean))];
  const group = widget.kind === 'bar' || widget.kind === 'donut' || widget.kind === 'table' ? widget.groupBy : '';
  const metric = widget.aggregation === 'ratio' ? widget.ratioField : widget.aggregation === 'count' ? '' : widget.valueField;
  return [...new Set([widget.dateField, group, metric, ...widget.filters.map(filter => filter.field)].filter(Boolean))];
}

/** Only columns sourced from current workspace metadata can be selected. */
export async function fetchWorkspaceDataset(source: DashboardSource, keys: string[], api: RestApiClient, signal?: {cancelled:boolean}): Promise<Dataset> {
  const fields = new Map<string, DashboardField>();
  for (const key of keys) {
    const field = source.fields.get(key);
    if (!field) throw Error('DASHBOARD_FIELD_UNAVAILABLE');
    fields.set(key, field);
  }
  const columns = [...new Set(['id', ...[...fields.values()].map(field => field.column).sort()])];
  const data = await fetchRecords(source.key, columns, api, signal);
  return { ...data, rows: projectDashboardRows(data.rows,fields), fields };
}

function projectDashboardRows(rows:RecordData[],fields:ReadonlyMap<string,DashboardField>):RecordData[]{
  return rows.map(row => {
    const projected: RecordData = { id: row.id };
    for (const field of fields.values()) {
      const raw = row[field.column];
      if (field.kind === 'composite') {
        projected[field.key] = raw && typeof raw === 'object' && field.property
          ? (raw as RecordData)[field.property] : undefined;
      } else if (field.kind === 'name') {
        const name = raw && typeof raw === 'object' ? raw as RecordData : {};
        projected[field.key] = [name.firstName, name.lastName].filter(v => typeof v === 'string' && v).join(' ');
      } else {
        projected[field.key] = field.kind === 'relation' ? row[field.key] : raw;
      }
    }
    return projected;
  });
}

/** Page of records fetched through the same delegated REST client. */
export async function fetchWorkspaceRecordPage(source:DashboardSource,keys:string[],api:RestApiClient,filter:string,cursor?:string):Promise<{rows:RecordData[];cursor:string|null;total:number|null}>{
  const fields=new Map<string,DashboardField>();
  for(const key of keys){const field=source.fields.get(key);if(!field)throw Error('DASHBOARD_FIELD_UNAVAILABLE');fields.set(key,field);}
  const query:Record<string,string|number>={fields:[...new Set(['id',...[...fields.values()].map(field=>field.column)])].sort().join(','),limit:PAGE_SIZE,depth:0,order_by:'id[AscNullsLast]'};
  if(filter)query.filter=filter;
  if(cursor)query.starting_after=cursor;
  const page=responseCollection(await api.get('/rest/'+source.key,{query}),source.key);
  if(page.rows.length>PAGE_SIZE||page.rows.some(row=>!row||typeof row.id!=='string'||!row.id)||new Set(page.rows.map(row=>row.id)).size!==page.rows.length)throw Error('DASHBOARD_REST_RECORD_ID');
  if(cursor&&page.cursor===cursor)throw Error('DASHBOARD_REST_CURSOR_LOOP');
  return {...page,rows:projectDashboardRows(page.rows,fields)};
}

export function dashboardValues(value: unknown): string[] {
  const values: unknown[] = Array.isArray(value) ? value : [value];
  return [...new Set(values.filter(entry => (typeof entry === 'string' && entry !== '') ||
    typeof entry === 'boolean' || (typeof entry === 'number' && Number.isFinite(entry))).map(String))];
}

export function uniqueDashboardAnswers(values:Iterable<string>,field:DashboardField|undefined):Pick<Summary,'points'|'groupValues'> {
  const answers=[...new Set(values)].filter(value=>value.trim()).map(key=>({key,label:displayDashboardValue(field,key)}));
  answers.sort((a,b)=>a.label.localeCompare(b.label,'es')||a.key.localeCompare(b.key,'es'));
  return {points:answers.map(answer=>({name:answer.label,value:null})),groupValues:answers.map(answer=>answer.key)};
}

function numericValue(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) return Number(value);
  return NaN;
}
function localDate(date:Date):string{
  const year=date.getFullYear(),month=String(date.getMonth()+1).padStart(2,'0'),day=String(date.getDate()).padStart(2,'0');
  return year+'-'+month+'-'+day;
}
export type Range = {from:Date|null;to:Date|null};
export function getRange(period:Period,now=new Date()):Range{
  const day=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const end=new Date(day);end.setDate(end.getDate()+1);
  if(period.key==='all')return {from:null,to:null};
  if(period.key==='custom'&&period.start&&period.end&&period.start<=period.end){
    const from=new Date(period.start+'T00:00:00');
    const to=new Date(period.end+'T00:00:00');to.setDate(to.getDate()+1);
    return {from,to};
  }
  if(period.key==='custom')return getRange({key:'30d'},now);
  if(period.key==='thisMonth')return {from:new Date(day.getFullYear(),day.getMonth(),1),to:end};
  if(period.key==='previousMonth')return {from:new Date(day.getFullYear(),day.getMonth()-1,1),to:new Date(day.getFullYear(),day.getMonth(),1)};
  const from=new Date(day);
  if(period.key==='yesterday'){from.setDate(from.getDate()-1);return {from,to:day};}
  if(period.key==='today')return {from,to:end};
  from.setDate(from.getDate()-(period.key==='7d'?6:period.key==='90d'?89:29));
  return {from,to:end};
}
export function previousDashboardRange(range:Range):Range{
  if(!range.from||!range.to)return {from:null,to:null};
  const calendarDay=(date:Date)=>Date.UTC(date.getFullYear(),date.getMonth(),date.getDate());
  const days=(calendarDay(range.to)-calendarDay(range.from))/86400000;
  const from=new Date(range.from);
  from.setDate(from.getDate()-days);
  return {from,to:range.from};
}
function within(value:unknown,range:Range):boolean{
  if(!range.from)return true;
  const millis=localTimestamp(value);
  return Number.isFinite(millis)&&millis>=range.from.getTime()&&(!range.to||millis<range.to.getTime());
}
const localTimestamp = (value: unknown): number => typeof value==='string'
  ? Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value+'T00:00:00' : value) : NaN;
export function filtered(rows:RecordData[],w:DashboardWidget,range:Range):RecordData[]{
  return rows.filter(row=>(!w.dateField||within(row[w.dateField],range))&&w.filters.every(f=>{
    const matches=f.field==='customTags' ? hasTag(row.customTags,f.value) : dashboardValues(row[f.field]).includes(f.value);
    return f.operator==='eq'?matches:!matches;
  }));
}
function aggregate(rows:RecordData[],w:DashboardWidget,field?:DashboardField):number|null {
  if(w.aggregation==='count')return rows.length;
  if(w.aggregation==='ratio'){
    if(!w.ratioField)return null;
    if(!rows.length)return null;
    return 100*rows.filter(row=>dashboardValues(row[w.ratioField]).includes(w.ratioValue)).length/rows.length;
  }
  if(w.aggregation==='distinct'){
    if(!w.valueField)return null;
    return new Set(rows.flatMap(row=>dashboardValues(row[w.valueField]))).size;
  }
  if(!w.valueField)return null;
  const numbers=rows.map(row=>{
    const value=row[w.valueField];
    return field?.kind==='rating'&&typeof value==='string'&&/^RATING_[1-5]$/.test(value)
      ? Number(value.slice(-1)) : numericValue(value);
  }).filter(Number.isFinite);
  if(!numbers.length)return null;
  let result:number|null=null;
  if(w.aggregation==='sum')result=numbers.reduce((a,b)=>a+b,0);
  if(w.aggregation==='avg')result=numbers.reduce((a,b)=>a+b/numbers.length,0);
  if(w.aggregation==='min')result=numbers.reduce((a,b)=>Math.min(a,b),Infinity);
  if(w.aggregation==='max')result=numbers.reduce((a,b)=>Math.max(a,b),-Infinity);
  return result!==null&&Number.isFinite(result)?result:null;
}
function groupKeys(row:RecordData,w:DashboardWidget,monthly=false):string[]{
  if(w.kind==='hour'||w.kind==='line'||w.kind==='area'){
    const time=localTimestamp(row[w.dateField]);
    if(!Number.isFinite(time)) return [];
    const date=new Date(time);
    if(w.kind==='hour')return [String(date.getHours()).padStart(2,'0')+':00'];
    return [localDate(date).slice(0,monthly?7:10)];
  }
  const values = w.groupBy === 'customTags' ? stringTags(row.customTags) : dashboardValues(row[w.groupBy]);
  return values.length ? values : [''];
}

function seriesPeriod(range:Range,rows:RecordData[],w:DashboardWidget):Range {
  if(range.from&&range.to)return range;
  const values=rows.map(r=>localTimestamp(r[w.dateField])).filter(Number.isFinite);
  if(!values.length)return {from:null,to:null};
  const min=new Date(Math.min(...values));
  const max=new Date(Math.max(...values));
  return {from:new Date(min.getFullYear(),min.getMonth(),min.getDate()),
    to:new Date(max.getFullYear(),max.getMonth(),max.getDate()+1)};
}
function monthDistance(range:Range):boolean{
  return Boolean(range.from&&range.to&&range.to.getTime()-range.from.getTime()>120*86400000);
}
function groupTimeline(rows:RecordData[],widget:DashboardWidget,monthly:boolean){
  const groups=new Map<string,RecordData[]>();
  for(const row of rows){
    const [key]=groupKeys(row,widget,monthly);
    if(!key)continue;
    const records=groups.get(key);
    if(records)records.push(row);
    else groups.set(key,[row]);
  }
  return groups;
}
function timelinePoints(groups:Map<string,RecordData[]>,w:DashboardWidget,range:Range,monthly:boolean,field?:DashboardField):Point[]{
  if(!range.from||!range.to)return [];
  const cursor=new Date(range.from);
  if(monthly)cursor.setDate(1);
  const points:Point[]=[];
  // At most 120 monthly buckets or 125 daily buckets. Longer historical ranges
  // are collapsed to existing buckets rather than silently truncating dates.
  const maxBuckets=monthly?120:125;
  for(let i=0;cursor<range.to&&i<maxBuckets;i++){
    const key=monthly?localDate(cursor).slice(0,7):localDate(cursor);
    points.push({name:key,value:aggregate(groups.get(key)??[],w,field)});
    if(monthly)cursor.setMonth(cursor.getMonth()+1);
    else cursor.setDate(cursor.getDate()+1);
  }
  if(cursor<range.to){
    // Highly unusual >10-year range. Preserve all known buckets rather than
    // representing a truncated timeline as the entire range.
    return [...groups.entries()].map(([name,records])=>({name,value:aggregate(records,w,field)}))
      .sort((a,b)=>a.name.localeCompare(b.name));
  }
  return points;
}
export function summarize(data:Dataset,w:DashboardWidget,period:Period,now=new Date()):Summary{
  const effective=w.periodOverride??period;
  const range=getRange(effective,now);
  const relevant=filtered(data.rows,w,range);
  if(w.kind==='answers'){
    const field=data.fields?.get(w.groupBy)??builtinDashboardCatalog.get(w.source)?.fields.get(w.groupBy);
    const answers=uniqueDashboardAnswers(relevant.flatMap(row=>groupKeys(row,w)),field);
    return {...answers,value:null,previous:null,complete:data.complete,total:data.total,overlappingGroups:false};
  }
  const metricField=data.fields?.get(w.valueField)??builtinDashboardCatalog.get(w.source)?.fields.get(w.valueField);
  const referenceRange=w.compare&&w.dateField&&range.from?previousDashboardRange(range):null;
  const referenceRows=referenceRange?filtered(data.rows,w,referenceRange):null;
  const previous=referenceRows?aggregate(referenceRows,w,metricField):null;
  const value=aggregate(relevant,w,metricField);
  if(w.kind==='line'||w.kind==='area'){
    const timelineRange=seriesPeriod(range,relevant,w);
    const monthly=monthDistance(timelineRange);
    const points=timelinePoints(groupTimeline(relevant,w,monthly),w,timelineRange,monthly,metricField);
    // Daily bins in equal calendar windows compare by their position in each window.
    // Longer periods retain a whole-window comparison without aligning uneven months.
    const previousPoints=referenceRange&&referenceRows&&!monthly
      ?timelinePoints(groupTimeline(referenceRows,w,false),w,referenceRange,false,metricField)
      :undefined;
    return {value,points,previous,complete:data.complete,total:data.total,overlappingGroups:false,
      ...(previousPoints?.length===points.length?{previousPoints}:{})};
  }
  const groups=new Map<string,RecordData[]>();
  const customTagLabels = new Map<string, string>();
  const groupByCustomTag = w.groupBy === 'customTags' && (w.kind === 'bar' || w.kind === 'donut' || w.kind === 'table');
  let overlappingGroups=false;
  if(w.kind!=='kpi')for(const row of relevant){
    const keys=groupKeys(row,w);
    if(keys.length>1)overlappingGroups=true;
    for(const value of keys){
      const key = groupByCustomTag ? tagKey(value) : value;
      if (groupByCustomTag && key && !customTagLabels.has(key)) customTagLabels.set(key, value);
      const group=groups.get(key)??[];group.push(row);groups.set(key,group);
    }
  }
  let points:Point[];
  let groupValues:string[]|undefined;
  if(w.kind==='hour'){
    points=Array.from({length:24},(_,i)=>{
      const name=String(i).padStart(2,'0')+':00';
      return {name,value:aggregate(groups.get(name)??[],w,metricField)};
    });
  }else{
    const field = data.fields?.get(w.groupBy) ?? builtinDashboardCatalog.get(w.source)?.fields.get(w.groupBy);
    const entries=[...groups.entries()].map(([key,records])=>({
      key:customTagLabels.get(key)??key,
      name:!w.groupBy ? t('All records') : key ? customTagLabels.get(key) ?? displayDashboardValue(field,key) : t('Uncategorized'),value:aggregate(records,w,metricField),
    }));
    entries.sort((a,b)=>a.value===null?(b.value===null?a.name.localeCompare(b.name):1):b.value===null?-1:b.value-a.value||a.name.localeCompare(b.name));
    points=entries.map(({name,value})=>({name,value}));
    if(w.groupBy)groupValues=entries.map(entry=>entry.key);
  }
  return {value,points,previous,complete:data.complete,total:data.total,overlappingGroups,...(groupValues?{groupValues}:{})};
}
export function formatMetric(value:number|null,aggregation:DashboardWidget['aggregation'],locale='en'):string{
  if(value===null||!Number.isFinite(value))return '—';
  return new Intl.NumberFormat(locale,{maximumFractionDigits:aggregation==='count'||aggregation==='distinct'?0:1}).format(value)+(aggregation==='ratio'?' %':'');
}
export function metricDelta(current:number|null,previous:number|null,locale='en'):string|null{
  if(current===null||previous===null)return null;
  if(previous===0)return current===0?'0 %':t('No baseline');
  const difference=(current-previous)/Math.abs(previous)*100;
  return (difference>0?'+':'')+new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(difference)+' %';
}
