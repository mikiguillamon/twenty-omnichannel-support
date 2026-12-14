import { t } from 'twenty-sdk/front-component';
import {
  checkDashboardSignal, dashboardDatePredicates, dashboardFilterPredicate, getRange, previousDashboardRange,
  monthlyTimeline, rawDashboardField, timelineMetricPoints, uniqueDashboardAnswers, workspaceWidgetFields,
  type DashboardSignal, type Range, type Summary, type Point,
} from './dashboard-analytics.ts';
import { analysisMetricLabel, validateAnalysis, type AnalysisResult, type AnalysisRow } from './dashboard-advanced-analytics.ts';
import { defaultAnalysisQuery, type AnalysisMetric } from './dashboard-advanced-config.ts';
import { displayDashboardValue, fieldLabel, type DashboardSource } from './dashboard-metadata.ts';
import { isSource, type DashboardWidget, type Period } from './dashboard-model.ts';

/**
 * Native Twenty 2.50 REST groupBy. Only use fields from live, permission-scoped
 * metadata; never request an application/service token or synthesize raw SQL.
 * Unsupported semantics intentionally stay on the complete-record path.
 */
export type NativeDashboardResult =
  | { kind: 'summary'; summary: Summary }
  | { kind: 'analysis'; analysis: AnalysisResult };
type Row = Record<string, unknown>;
type Query = Record<string, string | number>;
export type NativeClient = { get(path: string, options: { query: Query; signal?: AbortSignal }): Promise<unknown> };
export type NativePlan = {
  signature: string;
  execute(api: NativeClient, signal?: DashboardSignal, cache?: Map<string,Promise<unknown>>): Promise<NativeDashboardResult>;
};
const GROUP_LIMIT=500;
const nativeDimensions=new Set(['TEXT','SELECT','RATING','BOOLEAN','NUMBER','NUMERIC','UUID']);
const distinctTypes=new Set(['TEXT','SELECT','RATING','BOOLEAN','UUID']);
const record=(value:unknown):value is Row=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));

/** Only unsupported queries or unverifiable partitions justify a record
 * read. A network failure, timeout or overloaded server must never fan out
 * into another 50 REST calls. Retry is an explicit user action. */
export function classifyNativeFailure(error:unknown):'denied'|'retry'|'fallback'{
  const status=record(error)?error.status:undefined;
  if(status===401||status===403)return 'denied';
  if(typeof status==='number')return [400,404,405,422].includes(status)?'fallback':'retry';
  return error instanceof Error&&error.message.startsWith('DASHBOARD_NATIVE_')?'fallback':'retry';
}
const capital=(key:string)=>key[0].toUpperCase()+key.slice(1);
function aggregateKey(source:DashboardSource,metric:AnalysisMetric):string|null{
  if(metric.aggregation==='count')return 'totalCount';
  const field=rawDashboardField(source,metric.field);
  if(!field)return null;
  if(metric.aggregation==='distinct')return distinctTypes.has(field.metadataType!)?'countUniqueValues'+capital(field.key):null;
  // NUMERIC (unlike NUMBER) is not exposed as a numerical aggregate in 2.50.
  if(field.metadataType==='NUMBER'||(field.metadataType==='RATING'&&metric.aggregation!=='sum'))return metric.aggregation+capital(field.key);
  return null;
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
// Settle both branches so a fast 400 cannot hide a slower 403.
async function pair<A,B>(left:Promise<A>,right:Promise<B>,optional?:(left:A)=>B|undefined):Promise<[A,B]>{
  const [a,b]=await Promise.allSettled([left,right]);
  if(a.status==='rejected'){
    if(b.status==='rejected'&&(classifyNativeFailure(b.reason)==='denied'||classifyNativeFailure(a.reason)==='fallback'))throw b.reason;
    throw a.reason;
  }
  if(b.status==='rejected'){
    const empty=optional?.(a.value);
    if(empty!==undefined&&classifyNativeFailure(b.reason)!=='denied')return [a.value,empty];
    throw b.reason;
  }
  return [a.value,b.value];
}
function verifyPartition(rows:Group[],count:number):void{
  // The endpoint has no cursor. A partial set of groups must not be used.
  if(rows.reduce((sum,row)=>sum+row.count,0)!==count)throw Error('DASHBOARD_NATIVE_INCOMPLETE_GROUPS');
}
function timelineCounts(groups:Group[],range:Range,monthly:boolean):Point[]{
  const values=new Map<string,number>();
  for(const group of groups){
    // Twenty's DAY and MONTH return local calendar dates, never timestamps.
    const date=group.tuple[0];
    if(!date||!/^\d{4}-\d{2}-\d{2}$/.test(date)||(monthly&&!date.endsWith('-01')))
      throw Error('DASHBOARD_NATIVE_INVALID_DATE');
    values.set(monthly?date.slice(0,7):date,group.count);
  }
  const points=timelineMetricPoints(values,range,monthly,0);
  for(const point of points)values.delete(point.name);
  if(values.size)throw Error('DASHBOARD_NATIVE_DATE_OUTSIDE_RANGE');
  return points;
}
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
  const timeline=widget.kind==='line'||widget.kind==='area';
  if(!analysis&&!answers&&!timeline&&!['kpi','bar','donut','table'].includes(widget.kind))return null;
  if(answers&&!widget.groupBy)return null;
  if(analysis&&validateAnalysis(analysis,source))return null;
  if(analysis?.mode==='union'&&analysis.dimensions.length!==1)return null;
  const dims=timeline?[widget.dateField]:analysis?(analysis.mode==='metrics'?[]:analysis.dimensions):widget.kind==='kpi'||!widget.groupBy?[]:[widget.groupBy];
  if(!timeline&&dims.some(key=>!nativeDimensions.has(rawDashboardField(source,key)?.metadataType??'')))return null;
  const predicates=widget.filters.map(filter=>dashboardFilterPredicate(source,filter));
  if(predicates.some(value=>value===null))return null;
  const base=[...new Set(predicates as string[])].sort();
  const range=getRange(widget.periodOverride??period,now);
  const date=dashboardDatePredicates(source,widget.dateField,range);
  if(date===null)return null;
  const monthly=timeline&&monthlyTimeline(range);
  let dateGrouping:{granularity:'MONTH'|'DAY';timeZone?:string}|undefined;
  if(timeline){
    if(!date.length||!range.from||!range.to||widget.aggregation!=='count')return null;
    // Keep unbounded or very long histories on the record path. The local
    // renderer collapses more than 120 months to just the populated buckets.
    const months=(range.to.getFullYear()-range.from.getFullYear())*12+range.to.getMonth()-range.from.getMonth();
    if(months>=120)return null;
    dateGrouping={granularity:monthly?'MONTH':'DAY'};
    if(source.fields.get(widget.dateField)?.metadataType==='DATE_TIME'){
      const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
      if(!zone)return null;
      dateGrouping.timeZone=zone;
    }
  }
  const current=[...base,...date];
  let previous:string[]|undefined;
  if(!analysis&&!answers&&widget.compare&&widget.dateField&&range.from&&range.to){
    const predicates=dashboardDatePredicates(source,widget.dateField,previousDashboardRange(range));
    if(predicates===null)return null;
    previous=[...base,...predicates];
  }
  const distribution=analysis&&(analysis.mode==='distribution'||analysis.mode==='union');
  const ratio=!analysis&&!answers&&widget.aggregation==='ratio';
  // A grouped ratio needs a numerator per group and a consistent snapshot.
  // The first native version implements ratios only for overall KPI values.
  if(ratio&&dims.length)return null;
  const ratioPredicate=ratio?dashboardFilterPredicate(source,{field:widget.ratioField,operator:'eq',value:widget.ratioValue}):undefined;
  if(ratio&&ratioPredicate===null)return null;
  const metrics:AnalysisMetric[]=distribution||ratio||answers?[{aggregation:'count',field:'',label:''}]:analysis?analysis.metrics:[
    {aggregation:widget.aggregation as AnalysisMetric['aggregation'],field:widget.valueField,label:''},
  ];
  const resolved=metrics.map(metric=>aggregateKey(source,metric));
  if(!resolved.length||resolved.some(key=>key===null))return null;
  const keys=resolved as string[];
  const path='/rest/'+source.key+'/groupBy';
  const labels=metrics.map(metric=>analysisMetricLabel(source,metric,analysis?.showMetricOperation));
  const signature=JSON.stringify({path,kind:widget.kind,mode:analysis?.mode,dims,dateGrouping,keys,current,previous,ratioPredicate,includeEmpty:analysis?.includeEmpty,distributionValue:analysis?.distributionValue,labels,types:dims.map(key=>source.fields.get(key)?.metadataType)});
  return {signature,async execute(api,signal,cache=new Map()){
    async function read(dimensions:string[],aggregate:string[],filters:string[]):Promise<Group[]>{
      checkDashboardSignal(signal);
      const requestKeys=[...new Set(['totalCount',...aggregate])];
      const query:Query={group_by:JSON.stringify(dimensions.map(key=>({[key]:dateGrouping??true}))),aggregate:JSON.stringify(requestKeys),limit:dimensions.length?GROUP_LIMIT:1};
      if(filters.length)query.filter='and('+[...new Set(filters)].sort().join(',')+')';
      // Clients may display different orders but can decode the same named
      // aggregates. Dimension order still determines each tuple's meaning.
      const key=JSON.stringify([path,query.group_by,query.filter,requestKeys.sort()]);
      let response=cache.get(key);
      if(!response){response=api.get(path,{query,signal:signal?.signal});cache.set(key,response);}
      const payload=await response;
      checkDashboardSignal(signal);
      return decodeGroups(payload,dimensions,aggregate);
    }
    async function overall(aggregate:string[],filters:string[]):Promise<Group>{
      const rows=await read([],aggregate,filters);
      if(rows.length!==1)throw Error('DASHBOARD_NATIVE_INCOMPLETE_TOTAL');
      return rows[0];
    }
    // Grouped analyses use the overall count only. This read is now shared
    // with count widgets regardless of the metrics in each partition.
    const totalRequest=overall(analysis&&dims.length?['totalCount']:keys,current);
    let total:Group,prior:Group|undefined,partition:Group[]=[],priorPartition:Group[]|undefined;
    if(dims.length){
      const currentReads=pair(totalRequest,read(distribution?[dims[0]]:dims,keys,current),
        value=>value.count===0?[]:undefined);
      const previousReads=previous
        ? pair(overall(keys,previous),timeline&&!monthly?read(dims,keys,previous):Promise.resolve(undefined))
        : Promise.resolve(undefined);
      const [currentResult,previousResult]=await pair(currentReads,previousReads);
      [total,partition]=currentResult;
      if(previousResult)[prior,priorPartition]=previousResult;
      verifyPartition(partition,total.count);
      if(prior&&priorPartition)verifyPartition(priorPartition,prior.count);
    }else{
      [total,prior]=await pair(totalRequest,previous?overall(keys,previous):Promise.resolve(undefined));
    }
    checkDashboardSignal(signal);
    if(timeline){
      const points=timelineCounts(partition,range,monthly);
      const previousPoints=priorPartition?timelineCounts(priorPartition,previousDashboardRange(range),false):undefined;
      return {kind:'summary',summary:{value:total.count,points,previous:prior?.count??null,total:total.count,
        complete:true,overlappingGroups:false,...(previousPoints?.length===points.length?{previousPoints}:{})}};
    }
    if(answers){
      const unique=uniqueDashboardAnswers(partition.map(row=>row.tuple[0]??''),source.fields.get(widget.groupBy));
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
        const partitions=[partition];
        for(let i=1;total.count&&i<dims.length;i+=2){
          const next=await pair(read([dims[i]],keys,current),
            i+1<dims.length?read([dims[i+1]],keys,current):Promise.resolve(undefined));
          for(const rows of next)if(rows){
            verifyPartition(rows,total.count);
            partitions.push(rows);
          }
        }
        for(const [index,grouped] of partitions.entries()){
          const dimension=dims[index];
          for(const row of grouped){
            const value=row.tuple[0];
            if(value===null&&!analysis.includeEmpty)continue;
            rows.push({key:analysis.mode==='union'?JSON.stringify(value):JSON.stringify([dimension,value]),label:analysis.mode==='union'?(value??t('Unanswered')):fieldLabel(source,dimension)+' · '+formatTuple(source,[dimension],row.tuple),values:[percent?100*row.count/total.count:row.count]});
          }
        }
        result.rows=sortRows(rows);
      }else{
        result.columns=analysis.metrics.map((metric,index)=>({label:labels[index],aggregation:metric.aggregation}));
        result.rows=sortRows(partition.filter(row=>analysis.includeEmpty||!row.tuple.includes(null)).map(row=>({key:JSON.stringify(row.tuple),label:formatTuple(source,dims,row.tuple),values:row.values})));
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
    const [totalValue,previousValue]=await pair(value(total,current),
      previous&&prior?value(prior,previous):Promise.resolve(null));
    let points:Point[]=[];
    let groupValues:string[]|undefined;
    if(widget.kind!=='kpi'&&total.count){
      if(dims.length){
        const entries=sortRows(partition.map(row=>({label:formatTuple(source,dims,row.tuple,t('Uncategorized')),values:row.values,key:row.tuple[0]??''})));
        points=entries.map(row=>({name:row.label,value:row.values[0]}));groupValues=entries.map(row=>row.key);
      }else points=[{name:t('All records'),value:totalValue}];
    }
    return {kind:'summary',summary:{value:totalValue,points,previous:previousValue,complete:true,total:total.count,overlappingGroups:false,...(groupValues?{groupValues}:{})}};
  }};
}
