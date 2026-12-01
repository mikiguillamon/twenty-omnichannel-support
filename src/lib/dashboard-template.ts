import { defaultAnalysisQuery, safeDashboardUrl } from './dashboard-advanced-config.ts';
import { isSource, isDashboardField, type Dashboard, type DashboardWidget } from './dashboard-model.ts';
import type { DashboardCatalog, DashboardFieldKind } from './dashboard-metadata.ts';
import { exportDashboard } from './dashboard-store.ts';

export type TemplateField = { field:string; kinds?:readonly DashboardFieldKind[]; label:string };
export type TemplateIssue = { widgetId:string; code:'source'|'field'|'type'|'configuration'|'link'; message:string; field?:string; kinds?:readonly DashboardFieldKind[] };
const numericKinds=['number','rating'] as const;
const dateKinds=['date','dateTime'] as const;
const dateTimeKinds=['dateTime'] as const;
const numericOperations=['sum','avg','min','max'];

export function dashboardTemplateFields(widget:DashboardWidget):TemplateField[]{
  if(widget.kind==='text'||widget.kind==='shortcut')return [];
  const result:TemplateField[]=[];
  const push=(field:string,label:string,kinds?:readonly DashboardFieldKind[])=>{if(field)result.push({field,label,kinds});};
  push(widget.dateField,'Fecha de referencia',widget.kind==='hour'?dateTimeKinds:dateKinds);
  for(const filter of widget.filters)push(filter.field,'Filtro');
  if(widget.kind==='analysis'){
    const query=widget.query??defaultAnalysisQuery();
    if(query.mode!=='metrics')for(const field of query.dimensions)push(field,'Dimensión');
    if(query.mode==='metrics'||query.mode==='grouped')for(const metric of query.metrics){
      if(metric.aggregation!=='count')push(metric.field,'Métrica',numericOperations.includes(metric.aggregation)?numericKinds:undefined);
    }
  }else{
    if(['bar','donut','table'].includes(widget.kind))push(widget.groupBy,'Agrupación');
    if(widget.aggregation==='ratio')push(widget.ratioField,'Campo del porcentaje');
    else if(widget.aggregation!=='count')push(widget.valueField,'Métrica',numericOperations.includes(widget.aggregation)?numericKinds:undefined);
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
    if(widget.kind==='analysis'){
      const query=widget.query??defaultAnalysisQuery();
      if(query.mode!=='metrics'&&!query.dimensions.length)issue('configuration','Selecciona las dimensiones en Studio.');
      if((query.mode==='metrics'||query.mode==='grouped')&&(!query.metrics.length||query.metrics.some(metric=>metric.aggregation!=='count'&&!metric.field)))issue('configuration','Completa las métricas en Studio.');
    }else if(widget.aggregation==='ratio'&&(!widget.ratioField||!widget.ratioValue))issue('configuration','Revisa el campo y el valor del porcentaje en Studio.');
    else if(widget.aggregation!=='count'&&widget.aggregation!=='ratio'&&!widget.valueField)issue('configuration','Selecciona la métrica en Studio.');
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
/** Remap every use of a field in one widget, including composite field keys.
 * Never silently remove filters or merge dimensions. */
export function remapTemplateField(dashboard:Dashboard,id:string,from:string,to:string):Dashboard{
  if(!isDashboardField(from)||!isDashboardField(to)||from===to)return dashboard;
  const widget=dashboard.widgets.find(entry=>entry.id===id);
  if(!widget)return dashboard;
  const rename=(field:string)=>field===from?to:field;
  const dimensions=widget.query?.dimensions.map(rename);
  if(dimensions&&new Set(dimensions).size!==dimensions.length)throw Error('DASHBOARD_TEMPLATE_DUPLICATE_DIMENSION');
  return patchWidget(dashboard,id,entry=>({...entry,
    dateField:rename(entry.dateField),groupBy:rename(entry.groupBy),valueField:rename(entry.valueField),ratioField:rename(entry.ratioField),
    filters:entry.filters.map(filter=>({...filter,field:rename(filter.field)})),
    ...(entry.query?{query:{...entry.query,dimensions:dimensions!,metrics:entry.query.metrics.map(metric=>({...metric,field:rename(metric.field)}))}}:{}),
  }));
}
export function remapTemplateLink(dashboard:Dashboard,id:string,url:string):Dashboard{
  return patchWidget(dashboard,id,widget=>widget.kind==='shortcut'?{...widget,url:url.slice(0,500)}:widget);
}

/** Portable by default. Configuration is not an export of business records.
 * Titles, labels and text remain intentional content; review them before sharing. */
export function exportDashboardTemplate(dashboard:Dashboard):string{
  const portable={...dashboard,isDefault:false,widgets:dashboard.widgets.map(widget=>({...widget,filters:[],ratioValue:'',url:''}))};
  const json=JSON.stringify(JSON.parse(exportDashboard(portable)));
  if(json.length>45000)throw Error('DASHBOARD_CONFIG_TOO_LARGE');
  return json;
}
