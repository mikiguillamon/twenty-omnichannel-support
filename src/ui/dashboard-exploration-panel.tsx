import { useState } from 'react';
import { isDataWidget, type Dashboard, type DashboardFilter } from '../lib/dashboard-model.ts';
import { fieldLabel, fieldOptions, displayDashboardValue, type DashboardCatalog, type DashboardSource } from '../lib/dashboard-metadata.ts';
import { MAX_EXPLORATION_FILTERS, type ExplorationFilter } from '../lib/dashboard-exploration.ts';
import type { CSSProperties } from 'react';

type Theme={button:CSSProperties;field:CSSProperties;muted:string};
export function ExplorationBar({dashboard,catalog,filters,onApply,onRemove,onClear,theme,disabled=false}:{
  dashboard:Dashboard;catalog:DashboardCatalog;filters:ExplorationFilter[];
  onApply:(source:string,filters:DashboardFilter[])=>boolean;onRemove:(index:number)=>void;onClear:()=>void;theme:Theme;disabled?:boolean;
}){
  const sources=[...new Set(dashboard.widgets.filter(w=>isDataWidget(w.kind)).map(w=>w.source))].map(key=>catalog.get(key)).filter((source):source is DashboardSource=>Boolean(source));
  const [expanded,setExpanded]=useState(false);
  const [draft,setDraft]=useState({source:'',field:'',value:'',operator:'eq' as DashboardFilter['operator']});
  const source=sources.find(item=>item.key===draft.source);
  const selected=source?.fields.get(draft.field);
  const options=fieldOptions(selected);
  const valid=Boolean(source&&selected&&draft.value.trim()&&draft.value.trim().length<=120&&!disabled);
  return <section aria-label="Filtros de exploración" style={{display:'grid',gap:6,minWidth:0}}>
    <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:8}}>
      <button type="button" style={theme.button} aria-expanded={expanded} disabled={disabled||!sources.length} onClick={()=>setExpanded(value=>!value)}>{expanded?'Cerrar filtros':filters.length?'Filtros ('+filters.length+')':'Filtros'}</button>
      {filters.length>0&&<button type="button" style={theme.button} onClick={onClear}>Limpiar filtros</button>}
    </div>
    {!!filters.length&&<div style={{display:'flex',flexWrap:'wrap',gap:6}}>
      {filters.map((filter,index)=>{
        const source=catalog.get(filter.source),field=source?.fields.get(filter.field);
        const label=(source?.label??filter.source)+' · '+fieldLabel(source,filter.field)+(filter.operator==='eq'?' = ':' ≠ ')+displayDashboardValue(field,filter.value);
        return <button key={filter.source+'|'+filter.field} type="button" style={{...theme.button,fontSize:12,whiteSpace:'normal',overflowWrap:'anywhere',maxWidth:'100%',textAlign:'left'}} aria-label={'Quitar filtro '+label} onClick={()=>onRemove(index)}>{label}{!field?' (campo no disponible)':''} <span aria-hidden="true">×</span></button>;
      })}
    </div>}
    {expanded&&<div style={{display:'flex',flexWrap:'wrap',alignItems:'end',gap:8}}>
      <label style={{flex:'1 1 155px',fontSize:12,display:'grid',gap:4}}>Objeto<select style={theme.field} value={draft.source} disabled={disabled} onChange={e=>setDraft({...draft,source:e.target.value,field:'',value:''})}><option value="">Selecciona un objeto</option>{sources.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
      <label style={{flex:'1 1 155px',fontSize:12,display:'grid',gap:4}}>Campo<select style={theme.field} disabled={!source||disabled} value={draft.field} onChange={e=>setDraft({...draft,field:e.target.value,value:''})}><option value="">Selecciona un campo</option>{[...(source?.fields.values()??[])].map(f=><option key={f.key} value={f.key}>{f.label}</option>)}</select></label>
      <label style={{flex:'0 1 110px',fontSize:12,display:'grid',gap:4}}>Condición<select style={theme.field} value={draft.operator} disabled={disabled} onChange={e=>setDraft({...draft,operator:e.target.value==='neq'?'neq':'eq'})}><option value="eq">Incluir</option><option value="neq">Excluir</option></select></label>
      <label style={{flex:'1 1 155px',fontSize:12,display:'grid',gap:4}}>Valor{options.length?<select style={theme.field} value={draft.value} disabled={disabled} onChange={e=>setDraft({...draft,value:e.target.value})}><option value="">Selecciona un valor</option>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>:<input style={theme.field} maxLength={120} disabled={!selected||disabled} value={draft.value} onChange={e=>setDraft({...draft,value:e.target.value})}/>}</label>
      <button type="button" style={theme.button} disabled={!valid} onClick={()=>{if(onApply(draft.source,[{field:draft.field,operator:draft.operator,value:draft.value.trim()}])){setDraft({...draft,value:''});setExpanded(false);}}}>Aplicar filtro</button>
      <span style={{flex:'1 1 100%',fontSize:11,color:theme.muted}}>Se aplica a todos los widgets de este objeto, además de sus filtros guardados. Hasta {MAX_EXPLORATION_FILTERS} filtros; un valor por campo.</span>
    </div>}
  </section>;
}
