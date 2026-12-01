import { isDashboardField, isSource, type DashboardFilter, type DashboardWidget, type Dashboard, type Period } from './dashboard-model.ts';
import { type AnalysisQuery, defaultAnalysisQuery } from './dashboard-advanced-config.ts';
import type { DashboardCatalog } from './dashboard-metadata.ts';

export const MAX_EXPLORATION_FILTERS=8;
export type ExplorationFilter=DashboardFilter & {source:string};
export type ExplorationState={dashboardId:string;filters:ExplorationFilter[]};
export type ViewPeriod={dashboardId:string;period:Period};
/** A temporary period is valid only for the currently displayed dashboard, outside edit mode. */
export function activeViewPeriod(dashboard:Dashboard|null,override:ViewPeriod|undefined,editing:boolean):ViewPeriod|undefined{
  return !editing&&dashboard&&override&&override.dashboardId===dashboard.id?override:undefined;
}
export type ChartActions={
  filter:(filters:DashboardFilter[])=>void;
  records:(filters:DashboardFilter[])=>void;
};

export function categoryFilter(field:string,value:unknown):DashboardFilter[]|undefined {
  return isDashboardField(field)&&typeof value==='string'&&value.length>0&&value.length<=120
    ?[{field,operator:'eq',value}]:undefined;
}
export function analysisRowFilters(query:AnalysisQuery|undefined,key:string):DashboardFilter[]|undefined{
  const q=query??defaultAnalysisQuery();
  if(q.mode==='metrics'||(q.mode==='union'&&q.dimensions.length!==1))return undefined;
  try{
    const raw:unknown=JSON.parse(key);
    let entries:[string,unknown][];
    if(q.mode==='grouped'){
      if(!Array.isArray(raw)||raw.length!==q.dimensions.length)return undefined;
      entries=q.dimensions.map((field,index)=>[field,raw[index]]);
    }else if(q.mode==='distribution'){
      if(!Array.isArray(raw)||raw.length!==2||typeof raw[0]!=='string'||!q.dimensions.includes(raw[0]))return undefined;
      entries=[[raw[0],raw[1]]];
    }else entries=[[q.dimensions[0],raw]];
    // Advanced analysis groups literal custom tag values, whereas the inbox
    // filter normalizes spelling. Do not drill into a different population.
    if(entries.some(([field,value])=>field==='customTags'||!categoryFilter(field,value)))return undefined;
    return entries.flatMap(([field,value])=>categoryFilter(field,value)!);
  }catch{return undefined;}
}
export function mergeExplorationFilters(current:ExplorationFilter[],source:string,filters:DashboardFilter[],catalog:DashboardCatalog,dashboard:Dashboard):ExplorationFilter[] {
  const definition=catalog.get(source);
  if(!isSource(source)||!definition||!dashboard.widgets.some(widget=>widget.source===source&&widget.kind!=='text'&&widget.kind!=='shortcut'))
    throw Error('DASHBOARD_FILTER_SOURCE_UNAVAILABLE');
  if(!filters.length||filters.some(f=>!definition.fields.has(f.field)||!categoryFilter(f.field,f.value)||!['eq','neq'].includes(f.operator)))
    throw Error('DASHBOARD_FILTER_UNAVAILABLE');
  const next=current.filter(f=>f.source!==source||!filters.some(filter=>filter.field===f.field));
  for(const filter of filters){
    const previous=next.findIndex(f=>f.source===source&&f.field===filter.field);
    if(previous>=0)next.splice(previous,1);
    next.push({source,field:filter.field,operator:filter.operator,value:filter.value});
  }
  if(next.length>MAX_EXPLORATION_FILTERS)throw Error('DASHBOARD_FILTER_LIMIT');
  return next;
}
export function withExploration(widget:DashboardWidget,filters:readonly ExplorationFilter[]):DashboardWidget{
  if(widget.kind==='text'||widget.kind==='shortcut')return widget;
  const matching=filters.filter(filter=>filter.source===widget.source);
  if(!matching.length)return widget;
  return {...widget,filters:[...widget.filters,...matching.map(({field,operator,value})=>({field,operator,value}))]
    .filter((f,index,all)=>all.findIndex(other=>other.field===f.field&&other.operator===f.operator&&other.value===f.value)===index)};
}

function csvCell(value:string|number|null):string{
  if(value===null)return '';
  if(typeof value==='number')return Number.isFinite(value)?String(value):'';
  // Spreadsheet formula injection is possible even in quoted CSV cells.
  const text=/^[\s\u0000-\u001f]*[=+\-@]|^[\t\r\n]/u.test(value)?"'"+value:value;
  return '"'+text.replace(/"/g,'""')+'"';
}
export function dashboardCsv(headers:string[],rows:(string|number|null)[][]):string{
  return '\uFEFF'+[headers,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n');
}
