import { useState, type CSSProperties } from 'react';
import { dashboardTemplateFields, inspectDashboardTemplate, isDashboardTemplateBlocker, remapTemplateSource, remapTemplateField, remapTemplateLink, remapTemplateRatioValue } from '../lib/dashboard-template.ts';
import { safeDashboardUrl } from '../lib/dashboard-advanced-config.ts';
import type { DashboardCatalog } from '../lib/dashboard-metadata.ts';
import { DASHBOARD_LINK_URL_LENGTH, dashboardLinkUrl, type Dashboard } from '../lib/dashboard-model.ts';

type Props={dashboard:Dashboard;catalog:DashboardCatalog|null;onChange:(dashboard:Dashboard)=>void;onConfirm:()=>void;onCancel:()=>void;onRetry:()=>void;styles:{card:CSSProperties;field:CSSProperties;btn:CSSProperties;primary:CSSProperties;muted:string}};
export function DashboardTemplateReview({dashboard,catalog,onChange,onConfirm,onCancel,onRetry,styles}:Props){
  const {card,field,btn,primary,muted}=styles;
  const [originalWidgets]=useState(()=>new Map(dashboard.widgets.map(widget=>[widget.id,widget])));
  const [reviewed,setReviewed]=useState(false);
  const issues=catalog?inspectDashboardTemplate(dashboard,catalog):[];
  const blockers=issues.filter(isDashboardTemplateBlocker);
  const warnings=issues.filter(issue=>!isDashboardTemplateBlocker(issue));
  const invalidLink=dashboard.widgets.some(widget=>
    widget.kind==='shortcut'&&widget.url&&!safeDashboardUrl(widget.url)||
    widget.kind==='links'&&widget.links?.some(link=>link.url.trim()&&!dashboardLinkUrl(link.url)));
  const sources=catalog?[...catalog.values()].sort((a,b)=>a.label.localeCompare(b.label)):[];
  function update(next:Dashboard){
    setReviewed(false);
    onChange(next);
  }
  return <section style={{...card,display:'grid',gap:14}} aria-label="Revisar plantilla importada">
    <div><strong style={{fontSize:15}}>Revisar plantilla · {dashboard.title}</strong><p style={{fontSize:12,color:muted,margin:'5px 0 0'}}>Los objetos y campos se comprueban en este workspace. No se consultan registros ni se crea ningún acceso hasta que guardes y publiques el panel.</p></div>
    {!catalog?<div role="status" style={{fontSize:13}}>El catálogo de objetos no está disponible. <button type="button" style={btn} onClick={onRetry}>Actualizar catálogo</button></div>:<>
      <div role="status" style={{fontSize:12,color:muted}}>{dashboard.widgets.length} widgets · {blockers.length} incompatibilidades · {warnings.length} avisos</div>
      {dashboard.widgets.map(widget=>{
        const widgetIssues=issues.filter(issue=>issue.widgetId===widget.id);
        const source=catalog.get(widget.source);
        const original=originalWidgets.get(widget.id)??widget;
        const requirements=dashboardTemplateFields(widget,original);
        const keys=[...new Set(requirements.map(requirement=>requirement.originalField))];
        const ratioOptions=widget.kind!=='analysis'&&widget.aggregation==='ratio'?source?.fields.get(widget.ratioField)?.options:undefined;
        if(widget.kind==='text')return null;
        return <details key={widget.id} open={widgetIssues.length>0} style={{borderBottom:'1px solid currentColor',paddingBottom:10}}>
          <summary style={{cursor:'pointer',fontSize:13,fontWeight:600,padding:'6px 0'}}>{widget.title} · {widgetIssues.length?widgetIssues.length+' por revisar':'Compatible'}</summary>
          <div style={{display:'grid',gap:9,paddingTop:8}}>
            {widgetIssues.map((issue,index)=><p key={index} style={{fontSize:12,color:muted,margin:0}}>{issue.message}</p>)}
            {widget.kind==='shortcut'?<label style={{fontSize:12}}>Destino del acceso<input style={field} value={widget.url} placeholder="/page/… o https://…" maxLength={DASHBOARD_LINK_URL_LENGTH} onChange={event=>update(remapTemplateLink(dashboard,widget.id,event.target.value))}/></label>:
            widget.kind==='links'?widget.links?.map(link=><label key={link.id} style={{fontSize:12}}>{link.title}
              <input style={field} value={link.url} placeholder="/page/… o https://…" maxLength={DASHBOARD_LINK_URL_LENGTH}
                onChange={event=>update(remapTemplateLink(dashboard,widget.id,event.target.value,link.id))}/>
            </label>):<>
              <label style={{fontSize:12}}>Objeto de destino<select style={field} value={widget.source} onChange={event=>update(remapTemplateSource(dashboard,widget.id,event.target.value))}>
                {!source&&<option value={widget.source}>{widget.source} · No disponible</option>}{sources.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}
              </select></label>
              {source&&keys.map(key=>{
                const uses=requirements.filter(requirement=>requirement.originalField===key);
                const target=uses[0].field;
                const sharedWith=keys.filter(other=>other!==key&&requirements.some(use=>use.originalField===other&&use.field===target));
                const options=[...source.fields.values()].filter(item=>uses.every(use=>!use.kinds||use.kinds.includes(item.kind)));
                return <label key={key} style={{fontSize:12}}>{uses.map(use=>use.label).filter((value,index,all)=>all.indexOf(value)===index).join(' / ')} · {key}
                  <select style={field} value={target} onChange={event=>update(remapTemplateField(dashboard,original,key,event.target.value))}>
                    {!options.some(item=>item.key===target)&&<option value={target}>{target} · No compatible</option>}{options.map(item=><option key={item.key} value={item.key}>{item.label} ({item.key})</option>)}
                  </select>
                  {!!sharedWith.length&&<small>Comparte el destino con {sharedWith.join(', ')}.</small>}
                </label>;
              })}
              {!!ratioOptions?.length&&<label style={{fontSize:12}}>Valor del porcentaje en destino
                <select style={field} value={widget.ratioValue} onChange={event=>update(remapTemplateRatioValue(dashboard,widget.id,event.target.value))}>
                  {!ratioOptions.some(option=>option.value===widget.ratioValue)&&<option value={widget.ratioValue} disabled>{widget.ratioValue?widget.ratioValue+' · No disponible':'Selecciona una opción'}</option>}
                  {ratioOptions.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>}
            </>}
          </div>
        </details>;
      })}
      <label style={{display:'flex',gap:8,alignItems:'flex-start',fontSize:12,lineHeight:1.6}}><input type="checkbox" checked={reviewed} onChange={event=>setReviewed(event.target.checked)}/>He revisado los nombres, textos, filtros y destinos. Los avisos de configuración pendientes se ajustarán en Studio antes de publicar.</label>
    </>}
    <div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button type="button" style={primary} disabled={!catalog||!!blockers.length||invalidLink||!reviewed} onClick={onConfirm}>Abrir borrador en Studio</button><button type="button" style={btn} onClick={onCancel}>Volver a la importación</button></div>
  </section>;
}
