import { useEffect, useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { AppPath, navigate } from 'twenty-sdk/front-component';
import type { Dashboard, DashboardFilter, Period } from '../lib/dashboard-model.ts';
import { PERIOD_LABELS } from '../lib/dashboard-model.ts';
import { fieldLabel, fieldOptions, displayDashboardValue, type DashboardCatalog, type DashboardSource } from '../lib/dashboard-metadata.ts';
import { MAX_EXPLORATION_FILTERS, type ExplorationFilter } from '../lib/dashboard-exploration.ts';
import { loadDrilldown, drilldownCell, type DrilldownRequest, type DrilldownPage } from '../lib/dashboard-drilldown.ts';
import type { CSSProperties } from 'react';

type Theme={button:CSSProperties;field:CSSProperties;surface:CSSProperties;muted:string};
export function ExplorationBar({dashboard,catalog,filters,onApply,onRemove,onClear,theme,disabled=false}:{
  dashboard:Dashboard;catalog:DashboardCatalog;filters:ExplorationFilter[];
  onApply:(source:string,filters:DashboardFilter[])=>boolean;onRemove:(index:number)=>void;onClear:()=>void;theme:Theme;disabled?:boolean;
}){
  const sources=[...new Set(dashboard.widgets.filter(w=>w.kind!=='text'&&w.kind!=='shortcut').map(w=>w.source))].map(key=>catalog.get(key)).filter((source):source is DashboardSource=>Boolean(source));
  const [expanded,setExpanded]=useState(false);
  const [draft,setDraft]=useState({source:'',field:'',value:'',operator:'eq' as DashboardFilter['operator']});
  const source=sources.find(item=>item.key===draft.source);
  const selected=source?.fields.get(draft.field);
  const options=fieldOptions(selected);
  const valid=Boolean(source&&selected&&draft.value.trim()&&draft.value.trim().length<=120&&!disabled);
  return <section aria-label="Filtros de exploración" style={{...theme.surface,display:'grid',gap:10,padding:12}}>
    <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:8}}>
      <strong style={{fontSize:13}}>Explorar datos</strong>
      <span role="status" style={{fontSize:12,color:theme.muted}}>{filters.length?filters.length+' filtros activos':'Sin filtros adicionales'} · Solo esta sesión</span>
      <div style={{flex:1}}/>
      <button type="button" style={theme.button} aria-expanded={expanded} disabled={disabled||!sources.length} onClick={()=>setExpanded(value=>!value)}>{expanded?'Cerrar filtros':'+ Filtro'}</button>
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
export function RecordExplorer({request,source,theme,onClose}:{request:DrilldownRequest;source:DashboardSource;theme:Theme;onClose:()=>void}){
  const [history,setHistory]=useState<{cursor:string|null;offset:number}[]>([{cursor:null,offset:0}]);
  const [page,setPage]=useState<DrilldownPage>();
  const [error,setError]=useState('');
  const [attempt,setAttempt]=useState(0);
  const [loading,setLoading]=useState(true);
  const position=history[history.length-1];
  useEffect(()=>{
    const signal={cancelled:false};
    setLoading(true);setError('');setPage(undefined);
    void loadDrilldown(source,request,new RestApiClient(),position.cursor,position.offset,signal).then(result=>{
      if(!signal.cancelled)setPage(result);
    }).catch(error=>{
      if(!signal.cancelled)setError(error instanceof Error&&error.message==='DASHBOARD_DRILLDOWN_LIMIT'?'Esta consulta requiere leer más de 3.000 registros. Añade filtros compatibles o abre el objeto en Twenty.':'No se pudieron comprobar los registros de esta consulta. Actualiza los datos o vuelve a intentarlo.');
    }).finally(()=>{if(!signal.cancelled)setLoading(false);});
    return()=>{signal.cancelled=true;};
  },[request,source,position,attempt]);
  return <section aria-label="Registros del widget" style={{...theme.surface,display:'grid',gap:12}}>
    <div style={{display:'flex',alignItems:'start',justifyContent:'space-between',gap:12}}>
      <div style={{minWidth:0}}><h2 style={{fontSize:16,margin:'0 0 4px'}}>{request.widget.title} · Registros</h2><p style={{fontSize:12,color:theme.muted,margin:0}}>{source.label} · {PERIOD_LABELS[(request.widget.periodOverride??request.period).key]} · Registros dentro del ámbito de la consulta; los valores vacíos pueden no contribuir a una métrica.</p></div>
      <button type="button" style={theme.button} onClick={onClose}>Cerrar</button>
    </div>
    {request.widget.filters.length>0&&<p style={{fontSize:12,color:theme.muted,margin:0,overflowWrap:'anywhere'}}>{request.widget.filters.map(f=>fieldLabel(source,f.field)+(f.operator==='eq'?' = ':' ≠ ')+displayDashboardValue(source.fields.get(f.field),f.value)).join(' · ')}</p>}
    {loading&&<p role="status" style={{fontSize:13,color:theme.muted}}>Consultando registros…</p>}
    {error&&<div role="alert" style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center',fontSize:13}}>{error}<button type="button" style={theme.button} onClick={()=>setAttempt(value=>value+1)}>Reintentar</button></div>}
    {page&&!loading&&<>
      {!page.rows.length?<p role="status" style={{fontSize:13,color:theme.muted}}>No hay registros en esta consulta.</p>:<div style={{overflow:'auto',maxHeight:420}}>
        <table style={{borderCollapse:'collapse',width:'100%',fontSize:12,textAlign:'left'}}><thead><tr><th scope="col" style={{padding:8}}>Registro</th>{page.columns.map(key=><th key={key} scope="col" style={{padding:8}}>{fieldLabel(source,key)}</th>)}</tr></thead>
          <tbody>{page.rows.map(row=><tr key={String(row.id)} style={{borderTop:'1px solid '+theme.muted+'44'}}><th scope="row" style={{padding:8,fontWeight:500}}>
            {source.singular&&typeof row.id==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(row.id)?<button type="button" style={theme.button} onClick={()=>{void navigate(AppPath.RecordShowPage,{objectNameSingular:source.singular!,objectRecordId:String(row.id)},undefined,{surface:'main'}).catch(()=>setError('No se pudo abrir el registro en Twenty.'));}}>Abrir<span style={{position:'absolute',width:1,height:1,overflow:'hidden'}}> {String(row.id)}</span></button>:String(row.id).slice(0,12)}
          </th>{page.columns.map(key=><td key={key} style={{padding:8,minWidth:90,overflowWrap:'anywhere',maxWidth:240}}>{drilldownCell(source,key,row[key])}</td>)}</tr>)}</tbody>
        </table></div>}
      <div style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}>
        <span role="status" style={{fontSize:12,color:theme.muted}}>{page.rows.length?page.offset+1:0}–{page.offset+page.rows.length}{page.total!==null?' de '+page.total.toLocaleString('es-ES'):''}</span><div style={{flex:1}}/>
        <button type="button" style={theme.button} disabled={history.length<=1} onClick={()=>setHistory(previous=>previous.slice(0,-1))}>Anterior</button>
        <button type="button" style={theme.button} disabled={!page.next||history.some(item=>item.cursor===page.next)} onClick={()=>setHistory(previous=>[...previous,{cursor:page.next,offset:page.offset+page.rows.length}])}>Siguiente</button>
      </div>
    </>}
  </section>;
}
