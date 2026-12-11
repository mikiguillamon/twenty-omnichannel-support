import { t } from 'twenty-sdk/front-component';
import { getRange, previousDashboardRange, uniqueDashboardAnswers, workspaceWidgetFields, type Range, type Summary, type Point } from './dashboard-analytics.ts';
import { analysisMetricLabel, validateAnalysis, type AnalysisResult, type AnalysisRow } from './dashboard-advanced-analytics.ts';
import { defaultAnalysisQuery, type AnalysisMetric } from './dashboard-advanced-config.ts';
import { displayDashboardValue, fieldLabel, type DashboardField, type DashboardSource } from './dashboard-metadata.ts';
import { isSource, type DashboardWidget, type DashboardFilter, type Period } from './dashboard-model.ts';

/**
 * Native Twenty 2.50 REST groupBy. Only use fields from live, permission-scoped
 * metadata; never request an application/service token or synthesize raw SQL.
 * Unsupported semantics intentionally stay on the complete-record path.
 */
export type NativeDashboardResult =
  | { kind: 'summary'; summary: Summary }
  | { kind: 'analysis'; analysis: AnalysisResult };
type Row = Record<string, unknown>;
type Signal = { cancelled: boolean };
type Query = Record<string, string | number>;
export type NativeClient = { get(path: string, options: { query: Query }): Promise<unknown> };
export type NativePlan = {
  signature: string;
  execute(api: NativeClient, signal?: Signal, cache?: Map<string,Promise<unknown>>): Promise<NativeDashboardResult>;
};
const GROUP_LIMIT=500;
const nativeDimensions=new Set(['TEXT','SELECT','RATING','BOOLEAN','NUMBER','NUMERIC','UUID']);
const distinctTypes=new Set(['TEXT','SELECT','RATING','BOOLEAN','UUID']);
const filterTypes=new Set(['TEXT','SELECT','RATING','BOOLEAN','UUID']);
const record=(value:unknown):value is Row=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const rawField=(source:DashboardSource,key:string):DashboardField|undefined=>{
  const field=source.fields.get(key);
  return field&&field.key===key&&field.column===key&&isSource(key)&&field.metadataType?field:undefined;
};
const capital=(key:string)=>key[0].toUpperCase()+key.slice(1);
function aggregateKey(source:DashboardSource,metric:AnalysisMetric):string|null{
  if(metric.aggregation==='count')return 'totalCount';
  const field=rawField(source,metric.field);
  if(!field)return null;
  if(metric.aggregation==='distinct')return distinctTypes.has(field.metadataType!)?'countUniqueValues'+capital(field.key):null;
  // NUMERIC (unlike NUMBER) is not exposed as a numerical aggregate in 2.50.
  if(field.metadataType==='NUMBER'||(field.metadataType==='RATING'&&metric.aggregation!=='sum'))return metric.aggregation+capital(field.key);
  return null;
}
function filterPredicate(source:DashboardSource,filter:DashboardFilter):string|null{
  const field=rawField(source,filter.field);
  // REST filter expressions are a grammar, not JSON. Do not interpolate
  // arbitrary input, quotes, delimiters, escaping or nested field paths.
  // Local neq includes missing values; native SQL neq may not.
  if(!field||!filterTypes.has(field.metadataType!)||filter.operator!=='eq'||!/^[\p{L}\p{N}_-]{1,120}$/u.test(filter.value))return null;
  if(field.metadataType==='BOOLEAN'&&!['true','false'].includes(filter.value))return null;
  if(field.metadataType==='UUID'&&!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(filter.value))return null;
  if(field.metadataType==='RATING'&&!/^RATING_[1-5]$/.test(filter.value))return null;
  return field.key+'[eq]:'+filter.value;
}
function dateString(date:Date):string{
  return String(date.getFullYear()).padStart(4,'0')+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');
}
function datePredicates(source:DashboardSource,widget:DashboardWidget,range:Range):string[]|null{
  if(!widget.dateField||!range.from)return [];
  const field=rawField(source,widget.dateField);
  if(!field||!['DATE','DATE_TIME'].includes(field.metadataType!)||!range.to||
    !Number.isFinite(range.from.getTime())||!Number.isFinite(range.to.getTime()))return null;
  if(field.metadataType==='DATE'){
    // Previous periods crossing DST can have non-midnight boundaries. Keep
    // those on the record path instead of rounding away part of a day.
    if([range.from,range.to].some(d=>d.getHours()||d.getMinutes()||d.getSeconds()||d.getMilliseconds()))return null;
    return [field.key+'[gte]:'+dateString(range.from),field.key+'[lt]:'+dateString(range.to)];
  }
  return [field.key+'[gte]:'+range.from.toISOString(),field.key+'[lt]:'+range.to.toISOString()];
}
function numberValue(value:unknown):number|null{
  if(value===null)return null;
  if(typeof value==='number'&&Number.isFinite(value))return value;
  if(typeof value==='string'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)&&Number.isFinite(Number(value)))return Number(value);
  throw Error('DASHBOARD_NATIVE_INVALID_NUMBER');
}
function countValue(value:unknown):number{
  const n=numberValue(value);
  if(n===null||!Number.isSafeInteger(n)||n<0)throw Error('DASHBOARD_NATIVE_INVALID_COUNT');
  return n;
}
type Group={tuple:(string|null)[];count:number;values:(number|null)[]};
type GroupRead = { rows: Group[] } | { error: unknown };
function decodeMetric(row:Row,key:string,count:number):number|null{
  if(!Object.hasOwn(row,key))throw Error('DASHBOARD_NATIVE_MISSING_METRIC');
  if(key==='totalCount')return count;
  if(key.startsWith('countUniqueValues'))return row[key]===null&&count===0?0:countValue(row[key]);
  return numberValue(row[key]);
}
function decodeGroups(payload:unknown,dimensions:string[],keys:string[]):Group[]{
  if(!Array.isArray(payload)||payload.length>GROUP_LIMIT)throw Error('DASHBOARD_NATIVE_INVALID_RESPONSE');
  const seen=new Set<string>();
  return payload.map(row=>{
    if(!record(row)||!Array.isArray(row.groupByDimensionValues)||row.groupByDimensionValues.length!==dimensions.length)
      throw Error('DASHBOARD_NATIVE_INVALID_DIMENSIONS');
    const tuple=row.groupByDimensionValues.map((value:unknown):string|null=>{
      if(value===null||value==='')return null;
      if(typeof value==='string'||typeof value==='boolean'||(typeof value==='number'&&Number.isFinite(value)))return String(value);
      throw Error('DASHBOARD_NATIVE_INVALID_DIMENSION');
    });
    const key=JSON.stringify(tuple);
    // SQL NULL and empty text can be separate groups. Merging their averages
    // or distinct counts would be unsafe. Fall back instead of merging blindly.
    if(seen.has(key))throw Error('DASHBOARD_NATIVE_DUPLICATE_GROUP');
    seen.add(key);
    const count=countValue(row.totalCount);
    if(dimensions.length&&!count)throw Error('DASHBOARD_NATIVE_EMPTY_GROUP');
    return {tuple,count,values:keys.map(key=>decodeMetric(row,key,count))};
  });
}
function sortRows<T extends {label:string;values:(number|null)[]}>(rows:T[]):T[]{
  return rows.sort((a,b)=>{
    const x=a.values[0],y=b.values[0];
    return x===null?(y===null?a.label.localeCompare(b.label,'es'):1):y===null?-1:y-x||a.label.localeCompare(b.label,'es');
  });
}
function formatTuple(source:DashboardSource,dimensions:string[],tuple:(string|null)[],empty=t('Unanswered')):string{
  return tuple.map((value,index)=>value===null?empty:displayDashboardValue(source.fields.get(dimensions[index]),value)).join(' · ');
}
export function createNativePlan(source:DashboardSource,widget:DashboardWidget,period:Period,now=new Date()):NativePlan|null{
  if(!isSource(source.key)||source.key!==widget.source||workspaceWidgetFields(widget).some(key=>!source.fields.has(key)))return null;
  const analysis=widget.kind==='analysis'?widget.query??defaultAnalysisQuery():undefined;
  const answers=widget.kind==='answers';
  if(!analysis&&!answers&&!['kpi','bar','donut','table'].includes(widget.kind))return null;
  if(answers&&!widget.groupBy)return null;
  if(analysis&&validateAnalysis(analysis,source))return null;
  if(analysis?.mode==='union'&&analysis.dimensions.length!==1)return null;
  const dims=analysis?(analysis.mode==='metrics'?[]:analysis.dimensions):widget.kind==='kpi'||!widget.groupBy?[]:[widget.groupBy];
  if(dims.some(key=>!nativeDimensions.has(rawField(source,key)?.metadataType??'')))return null;
  const predicates=widget.filters.map(filter=>filterPredicate(source,filter));
  if(predicates.some(value=>value===null))return null;
  const base=predicates as string[];
  const range=getRange(widget.periodOverride??period,now);
  const date=datePredicates(source,widget,range);
  if(date===null)return null;
  const current=[...base,...date];
  let previous:string[]|undefined;
  if(!analysis&&!answers&&widget.compare&&widget.dateField&&range.from&&range.to){
    const predicates=datePredicates(source,widget,previousDashboardRange(range));
    if(predicates===null)return null;
    previous=[...base,...predicates];
  }
  const distribution=analysis&&(analysis.mode==='distribution'||analysis.mode==='union');
  const ratio=!analysis&&!answers&&widget.aggregation==='ratio';
  // A grouped ratio needs a numerator per group and a consistent snapshot.
  // The first native version implements ratios only for overall KPI values.
  if(ratio&&dims.length)return null;
  const ratioPredicate=ratio?filterPredicate(source,{field:widget.ratioField,operator:'eq',value:widget.ratioValue}):undefined;
  if(ratio&&ratioPredicate===null)return null;
  const metrics:AnalysisMetric[]=distribution||ratio||answers?[{aggregation:'count',field:'',label:''}]:analysis?analysis.metrics:[
    {aggregation:widget.aggregation as AnalysisMetric['aggregation'],field:widget.valueField,label:''},
  ];
  const resolved=metrics.map(metric=>aggregateKey(source,metric));
  if(!resolved.length||resolved.some(key=>key===null))return null;
  const keys=resolved as string[];
  const path='/rest/'+source.key+'/groupBy';
  const labels=metrics.map(metric=>analysisMetricLabel(source,metric,analysis?.showMetricOperation));
  const signature=JSON.stringify({path,kind:widget.kind,mode:analysis?.mode,dims,keys,current,previous,ratioPredicate,includeEmpty:analysis?.includeEmpty,distributionValue:analysis?.distributionValue,labels,types:dims.map(key=>source.fields.get(key)?.metadataType)});
  return {signature,async execute(api,signal,cache=new Map()){
    async function read(dimensions:string[],aggregate:string[],filters:string[]):Promise<Group[]>{
      if(signal?.cancelled)throw Error('DASHBOARD_CANCELLED');
      const query:Query={group_by:JSON.stringify(dimensions.map(key=>({[key]:true}))),aggregate:JSON.stringify([...new Set(['totalCount',...aggregate])]),limit:dimensions.length?GROUP_LIMIT:1};
      if(filters.length)query.filter='and('+filters.join(',')+')';
      const key=JSON.stringify([path,query]);
      let response=cache.get(key);
      if(!response){response=api.get(path,{query});cache.set(key,response);}
      const payload=await response;
      if(signal?.cancelled)throw Error('DASHBOARD_CANCELLED');
      return decodeGroups(payload,dimensions,aggregate);
    }
    async function overall(aggregate:string[],filters:string[]):Promise<Group>{
      const rows=await read([],aggregate,filters);
      if(rows.length!==1)throw Error('DASHBOARD_NATIVE_INCOMPLETE_TOTAL');
      return rows[0];
    }
    async function groups(dimensions:string[],aggregate:string[],filters:string[],count:number, pending?:Promise<GroupRead>):Promise<Group[]>{
      const result = pending ? await pending : { rows: await read(dimensions,aggregate,filters) };
      if ('error' in result) throw result.error;
      const {rows}=result;
      // The REST endpoint does not expose a cursor or an explicit truncated
      // flag. Compare its entire partition with an independently computed count.
      if(rows.reduce((sum,row)=>sum+row.count,0)!==count)throw Error('DASHBOARD_NATIVE_INCOMPLETE_GROUPS');
      return rows;
    }
    const totalRequest=overall(keys,current);
    // A summary chart can fetch its single partition while the total is in flight.
    // Keep an early failure handled even if an empty total makes it unnecessary.
    const summaryGroups = !analysis && dims.length
      ? read(dims,keys,current).then(rows=>({rows}),error=>({error}))
      : undefined;
    const total=await totalRequest;
    if(answers){
      const entries=total.count?await groups(dims,keys,current,total.count,summaryGroups):[];
      const unique=uniqueDashboardAnswers(entries.map(row=>row.tuple[0]??''),source.fields.get(widget.groupBy));
      return {kind:'summary',summary:{...unique,value:null,previous:null,complete:true,total:total.count,overlappingGroups:false}};
    }
    if(analysis){
      const result:AnalysisResult={columns:[],rows:[],recordCount:total.count,overlap:false};
      if(analysis.mode==='metrics'){
        result.columns=[{label:t('Value'),aggregation:analysis.metrics[0]?.aggregation??'count'}];
        result.rows=analysis.metrics.map((_,index)=>({key:String(index),label:labels[index],values:[total.values[index]]}));
      }else if(distribution){
        const percent=analysis.distributionValue==='percent';
        result.columns=[{label:percent?t('% of records'):t('Records'),aggregation:percent?'percent':'count'}];
        const rows:AnalysisRow[]=[];
        for(const dimension of dims){
          const grouped=await groups([dimension],['totalCount'],current,total.count);
          for(const row of grouped){
            const value=row.tuple[0];
            if(value===null&&!analysis.includeEmpty)continue;
            rows.push({key:analysis.mode==='union'?JSON.stringify(value):JSON.stringify([dimension,value]),label:analysis.mode==='union'?(value??t('Unanswered')):fieldLabel(source,dimension)+' · '+formatTuple(source,[dimension],row.tuple),values:[percent?100*row.count/total.count:row.count]});
          }
        }
        result.rows=sortRows(rows);
      }else{
        result.columns=analysis.metrics.map((metric,index)=>({label:labels[index],aggregation:metric.aggregation}));
        const grouped=await groups(dims,keys,current,total.count);
        result.rows=sortRows(grouped.filter(row=>analysis.includeEmpty||!row.tuple.includes(null)).map(row=>({key:JSON.stringify(row.tuple),label:formatTuple(source,dims,row.tuple),values:row.values})));
      }
      return {kind:'analysis',analysis:result};
    }
    async function value(group:Group,filters:string[]):Promise<number|null>{
      if(!ratio)return group.values[0];
      if(!group.count)return null;
      const numerator=await overall(['totalCount'],[...filters,ratioPredicate!]);
      if(numerator.count>group.count)throw Error('DASHBOARD_NATIVE_INVALID_RATIO');
      return 100*numerator.count/group.count;
    }
    let previousValue:number|null=null;
    if(previous)previousValue=await value(await overall(keys,previous),previous);
    let points:Point[]=[];
    let groupValues:string[]|undefined;
    const totalValue=await value(total,current);
    if(widget.kind!=='kpi'&&total.count){
      if(dims.length){
        const entries=sortRows((await groups(dims,keys,current,total.count,summaryGroups)).map(row=>({label:formatTuple(source,dims,row.tuple,t('Uncategorized')),values:row.values,key:row.tuple[0]??''})));
        points=entries.map(row=>({name:row.label,value:row.values[0]}));groupValues=entries.map(row=>row.key);
      }else points=[{name:t('All records'),value:totalValue}];
    }
    return {kind:'summary',summary:{value:totalValue,points,previous:previousValue,complete:true,total:total.count,overlappingGroups:false,...(groupValues?{groupValues}:{})}};
  }};
}
