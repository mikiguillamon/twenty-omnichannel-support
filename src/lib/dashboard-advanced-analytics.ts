import { t } from 'twenty-sdk/front-component';
import { dashboardValues, filtered, getRange, type Dataset, type RecordData } from './dashboard-analytics.ts';
import { defaultAnalysisQuery, type AnalysisMetric, type AnalysisQuery } from './dashboard-advanced-config.ts';
import { displayDashboardValue, fieldLabel, type DashboardSource, type DashboardField } from './dashboard-metadata.ts';
import { type DashboardWidget, type Period } from './dashboard-model.ts';

export type AnalysisColumn={label:string;aggregation:AnalysisMetric['aggregation']|'percent'};
export type AnalysisRow={key:string;label:string;values:(number|null)[]};
export type AnalysisResult={columns:AnalysisColumn[];rows:AnalysisRow[];recordCount:number;overlap:boolean};
const MAX_MEMBERSHIPS=100_000;
const MAX_GROUPS=5_000;
const numericOperations=new Set(['sum','avg','min','max']);
const names:Record<AnalysisMetric['aggregation'],string>={count:'Count',distinct:'Unique values',sum:'Sum',avg:'Mean',min:'Minimum',max:'Maximum'};
const isNumeric=(field:DashboardField|undefined)=>field?.kind==='number'||field?.kind==='rating';
export function analysisMetricLabel(source:DashboardSource,metric:AnalysisMetric,showOperation=true):string{
  if(metric.label)return metric.label;
  const operation=t(names[metric.aggregation]);
  if(metric.aggregation==='count')return operation;
  const field=fieldLabel(source,metric.field);
  return showOperation?operation+': '+field:field;
}
export function validateAnalysis(query:AnalysisQuery,source:DashboardSource):string|undefined {
  if(query.mode!=='metrics'&&!query.dimensions.length)return t('Select at least one grouping or answer field.');
  if(query.mode!=='metrics'&&query.dimensions.some(key=>!source.fields.has(key)))return t('One or more fields are no longer available.');
  if(query.mode==='metrics'||query.mode==='grouped'){
    if(!query.metrics.length)return t('Add at least one metric.');
    for(const metric of query.metrics){
      if(metric.aggregation==='count')continue;
      if(!metric.field||!source.fields.has(metric.field))return t('Select an available field for each metric.');
      if(numericOperations.has(metric.aggregation)&&!isNumeric(source.fields.get(metric.field)))return t('Select a number or rating field.');
    }
  }
  return undefined;
}
function numeric(value:unknown,field:DashboardField|undefined):number|null {
  if(field?.kind==='rating'&&typeof value==='string'&&/^RATING_[1-5]$/.test(value))return Number(value.slice(-1));
  if(typeof value==='number')return Number.isFinite(value)?value:null;
  if(typeof value==='string'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)){
    const result=Number(value);return Number.isFinite(result)?result:null;
  }
  return null;
}
function calculate(rows:RecordData[],metric:AnalysisMetric,field:DashboardField|undefined):number|null {
  if(metric.aggregation==='count')return rows.length;
  if(metric.aggregation==='distinct')return new Set(rows.flatMap(row=>dashboardValues(row[metric.field]))).size;
  const values=rows.map(row=>numeric(row[metric.field],field)).filter((value):value is number=>value!==null);
  if(!values.length)return null;
  let result:number|null=null;
  if(metric.aggregation==='sum')result=values.reduce((sum,value)=>sum+value,0);
  if(metric.aggregation==='avg')result=values.reduce((sum,value)=>sum+value/values.length,0);
  if(metric.aggregation==='min')result=values.reduce((min,value)=>Math.min(min,value),Infinity);
  if(metric.aggregation==='max')result=values.reduce((max,value)=>Math.max(max,value),-Infinity);
  return result!==null&&Number.isFinite(result)?result:null;
}
export function summarizeAdvanced(data:Dataset,widget:DashboardWidget,period:Period,now=new Date()):AnalysisResult {
  if(!data.complete)throw Error('DASHBOARD_INCOMPLETE_DATA');
  const query=widget.query??defaultAnalysisQuery();
  const source:DashboardSource={key:widget.source,label:widget.source,fields:data.fields??new Map()};
  if(validateAnalysis(query,source))throw Error('DASHBOARD_ANALYSIS_INVALID');
  const records=filtered(data.rows,widget,getRange(widget.periodOverride??period,now));
  const result:AnalysisResult={columns:[],rows:[],recordCount:records.length,overlap:false};
  const label=(metric:AnalysisMetric)=>analysisMetricLabel(source,metric,query.showMetricOperation);
  const metricValue=(rows:RecordData[],metric:AnalysisMetric)=>calculate(rows,metric,source.fields.get(metric.field));
  if(query.mode==='metrics'){
    result.columns=[{label:t('Value'),aggregation:query.metrics[0]?.aggregation??'count'}];
    result.rows=query.metrics.map((metric,index)=>({key:String(index),label:label(metric),values:[metricValue(records,metric)]}));
    return result;
  }
  if(query.mode==='distribution'||query.mode==='union'){
    const counts=new Map<string,{label:string;count:number}>();
    let memberships=0;
    const add=(key:string,name:string)=>{
      if(++memberships>MAX_MEMBERSHIPS)throw Error('DASHBOARD_ANALYSIS_LIMIT');
      const current=counts.get(key);
      if(current)current.count++;
      else {if(counts.size>=MAX_GROUPS)throw Error('DASHBOARD_ANALYSIS_LIMIT');counts.set(key,{label:name,count:1});}
    };
    for(const row of records){
      const combined=new Set<string|null>();
      for(const field of query.dimensions){
        const values:(string|null)[]=dashboardValues(row[field]);
        if(!values.length&&query.includeEmpty)values.push(null);
        if(values.length>1)result.overlap=true;
        for(const value of values){
          if(query.mode==='union')combined.add(value);
          else add(JSON.stringify([field,value]),fieldLabel(source,field)+' · '+(value===null?t('Unanswered'):displayDashboardValue(source.fields.get(field),value)));
        }
      }
      if(query.mode==='union'){
        if(combined.size>1)result.overlap=true;
        for(const value of combined)add(JSON.stringify(value),value===null?t('Unanswered'):value);
      }
    }
    const percent=query.distributionValue==='percent';
    result.columns=[{label:percent?t('% of records'):t('Records'),aggregation:percent?'percent':'count'}];
    result.rows=[...counts.entries()].map(([key,item])=>({key,label:item.label,values:[percent?100*item.count/records.length:item.count]}))
      .sort((a,b)=>(b.values[0]??0)-(a.values[0]??0)||a.label.localeCompare(b.label,'es'));
    return result;
  }
  const groups=new Map<string,{label:string;records:RecordData[]}>();
  let memberships=0;
  for(const row of records){
    let tuples:(string|null)[][]=[[]];
    for(const field of query.dimensions){
      const values:(string|null)[]=dashboardValues(row[field]);
      if(!values.length&&query.includeEmpty)values.push(null);
      if(tuples.length*values.length>MAX_MEMBERSHIPS-memberships)throw Error('DASHBOARD_ANALYSIS_LIMIT');
      tuples=tuples.flatMap(tuple=>values.map(value=>[...tuple,value]));
    }
    if(tuples.length>1)result.overlap=true;
    for(const tuple of tuples){
      if(++memberships>MAX_MEMBERSHIPS)throw Error('DASHBOARD_ANALYSIS_LIMIT');
      const key=JSON.stringify(tuple);
      const group=groups.get(key);
      if(group)group.records.push(row);
      else {
        if(groups.size>=MAX_GROUPS)throw Error('DASHBOARD_ANALYSIS_LIMIT');
        groups.set(key,{label:tuple.map((value,index)=>value===null?t('Unanswered'):displayDashboardValue(source.fields.get(query.dimensions[index]),value)).join(' · '),records:[row]});
      }
    }
  }
  result.columns=query.metrics.map(metric=>({label:label(metric),aggregation:metric.aggregation}));
  result.rows=[...groups.entries()].map(([key,group])=>({key,label:group.label,values:query.metrics.map(metric=>metricValue(group.records,metric))}))
    .sort((a,b)=>(b.values[0]??-Infinity)-(a.values[0]??-Infinity)||a.label.localeCompare(b.label,'es'));
  return result;
}
