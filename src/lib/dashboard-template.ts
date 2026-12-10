import { defaultAnalysisQuery, safeDashboardUrl } from './dashboard-advanced-config.ts';
import { DASHBOARD_LINK_URL_LENGTH, dashboardLinkListProblem, isDataWidget, isSource, isDashboardField, type Dashboard, type DashboardWidget } from './dashboard-model.ts';
import type { DashboardCatalog, DashboardFieldKind } from './dashboard-metadata.ts';
import { exportDashboard } from './dashboard-store.ts';

export type TemplateField = { field:string; originalField:string; kinds?:readonly DashboardFieldKind[]; label:string };
export type TemplateIssue = { widgetId:string; code:'source'|'field'|'type'|'value'|'configuration'|'link'; message:string; field?:string; kinds?:readonly DashboardFieldKind[] };
export const isDashboardTemplateBlocker=(issue:TemplateIssue):boolean=>
  issue.code==='source'||issue.code==='field'||issue.code==='type'||issue.code==='value';
const numericKinds=['number','rating'] as const;
const dateKinds=['date','dateTime'] as const;
const dateTimeKinds=['dateTime'] as const;
const numericOperations=['sum','avg','min','max'];

export function dashboardTemplateFields(widget:DashboardWidget,original:DashboardWidget=widget):TemplateField[]{
  if(!isDataWidget(widget.kind))return [];
  const result:TemplateField[]=[];
  const push=(field:string,originalField:string,label:string,kinds?:readonly DashboardFieldKind[])=>{if(field)result.push({field,originalField,label,kinds});};
  push(widget.dateField,original.dateField,'Fecha de referencia',widget.kind==='hour'?dateTimeKinds:dateKinds);
  widget.filters.forEach((filter,index)=>push(filter.field,original.filters[index].field,'Filtro'));
  if(widget.kind==='analysis'){
    const query=widget.query??defaultAnalysisQuery();
    const originalQuery=original.query??defaultAnalysisQuery();
    if(query.mode!=='metrics')query.dimensions.forEach((field,index)=>push(field,originalQuery.dimensions[index],'Dimensión'));
    if(query.mode==='metrics'||query.mode==='grouped')query.metrics.forEach((metric,index)=>{
      if(metric.aggregation!=='count')push(metric.field,originalQuery.metrics[index].field,'Métrica',numericOperations.includes(metric.aggregation)?numericKinds:undefined);
    });
  }else if(widget.kind==='answers'){
    push(widget.groupBy,original.groupBy,'Campo de respuesta');
  }else{
    if(['bar','donut','table'].includes(widget.kind))push(widget.groupBy,original.groupBy,'Agrupación');
    if(widget.aggregation==='ratio')push(widget.ratioField,original.ratioField,'Campo del porcentaje');
    else if(widget.aggregation!=='count')push(widget.valueField,original.valueField,'Métrica',numericOperations.includes(widget.aggregation)?numericKinds:undefined);
  }
  return result;
}

/** Metadata-only validation. No source records or external URLs are fetched. */
export function inspectDashboardTemplate(dashboard:Dashboard,catalog:DashboardCatalog):TemplateIssue[]{
  const issues:TemplateIssue[]=[];
  for(const widget of dashboard.widgets){
    const issue=(code:TemplateIssue['code'],message:string,field?:string,kinds?:readonly DashboardFieldKind[])=>issues.push({widgetId:widget.id,code,message,field,kinds});
    if(widget.kind==='text')continue;
    if(widget.kind==='shortcut'){
      if(!widget.url)issue('link','Configura el destino de este acceso.');
      else if(!safeDashboardUrl(widget.url))issue('link','El destino no es una URL permitida.');
      else if(widget.url.startsWith('/'))issue('link','Revisa este enlace interno: puede apuntar a otro workspace.');
      continue;
    }
    if(widget.kind==='links'){
      const problem=dashboardLinkListProblem(widget.links);
      if(problem)issue('link',problem);
      if(widget.links?.some(link=>link.url.startsWith('/')))issue('link','Revisa los enlaces internos: pueden apuntar a otro workspace.');
      continue;
    }
    const source=catalog.get(widget.source);
    if(!source){issue('source','El objeto '+widget.source+' no está disponible en este workspace.');continue;}
    const seen=new Set<string>();
    for(const requirement of dashboardTemplateFields(widget)){
      const {field,kinds,label}=requirement;
      const actual=source.fields.get(field);
      const code=!actual?'field':kinds&&!kinds.includes(actual.kind)?'type':undefined;
      if(code&&!seen.has(code+':'+field)){
        seen.add(code+':'+field);
        issue(code,label+': '+field+(code==='field'?' no está disponible.':' tiene un tipo incompatible.'),field,kinds);
      }
    }
    if(['line','area','hour'].includes(widget.kind)&&!widget.dateField)issue('configuration','Selecciona una fecha de referencia en Studio.');
    if(['bar','donut','table'].includes(widget.kind)&&!widget.groupBy)issue('configuration','Revisa la agrupación en Studio.');
    if(widget.kind==='answers'&&!widget.groupBy)issue('configuration','Selecciona el campo de respuesta en Studio.');
    if(widget.kind==='analysis'){
      const query=widget.query??defaultAnalysisQuery();
      if(query.mode!=='metrics'&&new Set(query.dimensions).size!==query.dimensions.length)issue('field','Dos dimensiones apuntan al mismo campo. Elige un destino distinto para cada una.');
      if(query.mode!=='metrics'&&!query.dimensions.length)issue('configuration','Selecciona las dimensiones en Studio.');
      if((query.mode==='metrics'||query.mode==='grouped')&&(!query.metrics.length||query.metrics.some(metric=>metric.aggregation!=='count'&&!metric.field)))issue('configuration','Completa las métricas en Studio.');
    }else if(widget.aggregation==='ratio'){
      const options=source.fields.get(widget.ratioField)?.options;
      if(!widget.ratioField||!widget.ratioValue)issue('configuration','Revisa el campo y el valor del porcentaje en Studio.');
      else if(options?.length&&!options.some(option=>option.value===widget.ratioValue)){
        issue('value','El valor del porcentaje no existe entre las opciones de destino. Selecciona una opción de este workspace.',widget.ratioField);
      }
    }else if(widget.aggregation!=='count'&&!widget.valueField)issue('configuration','Selecciona la métrica en Studio.');
    for(const filter of widget.filters){
      const options=source.fields.get(filter.field)?.options;
      if(options?.length&&!options.some(option=>option.value===filter.value))issue('configuration','Revisa un valor de filtro que no figura en las opciones del campo '+filter.field+'.');
    }
  }
  return issues;
}

function patchWidget(dashboard:Dashboard,id:string,update:(widget:DashboardWidget)=>DashboardWidget):Dashboard{
  if(!dashboard.widgets.some(widget=>widget.id===id))return dashboard;
  return {...dashboard,widgets:dashboard.widgets.map(widget=>widget.id===id?update(widget):widget)};
}
export function remapTemplateSource(dashboard:Dashboard,id:string,source:string):Dashboard{
  if(!isSource(source))return dashboard;
  return patchWidget(dashboard,id,widget=>({...widget,source}));
}
/** The review only renames references. Their positions in the imported widget
 * stay stable while the user changes mappings, including swaps. */
export function remapTemplateField(dashboard:Dashboard,original:DashboardWidget,from:string,to:string):Dashboard{
  if(!isDashboardField(from)||!isDashboardField(to))return dashboard;
  const rename=(origin:string|undefined,current:string)=>origin===from?to:current;
  return patchWidget(dashboard,original.id,entry=>({...entry,
    dateField:rename(original.dateField,entry.dateField),groupBy:rename(original.groupBy,entry.groupBy),
    valueField:rename(original.valueField,entry.valueField),ratioField:rename(original.ratioField,entry.ratioField),
    filters:entry.filters.map((filter,index)=>({...filter,field:rename(original.filters[index]?.field,filter.field)})),
    ...(entry.query?{query:{...entry.query,
      dimensions:entry.query.dimensions.map((field,index)=>rename(original.query?.dimensions[index],field)),
      metrics:entry.query.metrics.map((metric,index)=>({...metric,field:rename(original.query?.metrics[index]?.field,metric.field)})),
    }}:{}),
  }));
}
export function remapTemplateRatioValue(dashboard:Dashboard,id:string,value:string):Dashboard{
  return patchWidget(dashboard,id,widget=>({...widget,ratioValue:value}));
}
export function remapTemplateLink(dashboard:Dashboard,id:string,url:string,linkId?:string):Dashboard{
  const destination=url.slice(0,DASHBOARD_LINK_URL_LENGTH);
  return patchWidget(dashboard,id,widget=>{
    if(widget.kind==='shortcut')return {...widget,url:destination};
    if(widget.kind==='links')return {...widget,links:widget.links?.map(link=>link.id===linkId?{...link,url:destination}:link)};
    return widget;
  });
}

/** Portable by default. Configuration is not an export of business records.
 * Titles, labels and text remain intentional content; review them before sharing. */
export function exportDashboardTemplate(dashboard:Dashboard):string{
  const portable={...dashboard,isDefault:false,widgets:dashboard.widgets.map(widget=>({...widget,filters:[],ratioValue:'',url:'',
    ...(widget.kind==='links'?{links:widget.links?.map(link=>({...link,url:''}))}:{}),
  }))};
  return exportDashboard(portable,{compact:true});
}
