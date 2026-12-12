import { t } from 'twenty-sdk/front-component';
import { useState } from 'react';
import { isDataWidget, type Dashboard, type DashboardFilter } from '../lib/dashboard-model.ts';
import { fieldLabel, fieldOptions, displayDashboardValue, type DashboardCatalog, type DashboardSource } from '../lib/dashboard-metadata.ts';
import { MAX_EXPLORATION_FILTERS, type ExplorationFilter } from '../lib/dashboard-exploration.ts';
import { DashboardIcon } from './dashboard-icon.tsx';
import type { CSSProperties, ReactNode } from 'react';

type Theme={button:CSSProperties;field:CSSProperties;muted:string};
export function ExplorationBar({dashboard,catalog,filters,onApply,onRemove,onClear,theme,children,disabled=false}:{
  dashboard:Dashboard;catalog:DashboardCatalog;filters:ExplorationFilter[];
  onApply:(source:string,filters:DashboardFilter[])=>boolean;onRemove:(index:number)=>void;onClear:()=>void;theme:Theme;children:ReactNode;disabled?:boolean;
}){
  const sources=[...new Set(dashboard.widgets.filter(w=>isDataWidget(w.kind)).map(w=>w.source))].map(key=>catalog.get(key)).filter((source):source is DashboardSource=>Boolean(source));
  const [expanded,setExpanded]=useState(false);
  const [draft,setDraft]=useState({source:'',field:'',value:'',operator:'eq' as DashboardFilter['operator']});
  const source=sources.find(item=>item.key===draft.source);
  const selected=source?.fields.get(draft.field);
  const options=fieldOptions(selected);
  const valid=Boolean(source&&selected&&draft.value.trim()&&draft.value.trim().length<=120&&!disabled);
  return <>
    <button type="button" style={theme.button} aria-expanded={expanded} disabled={disabled||!sources.length} onClick={()=>setExpanded(value=>!value)}>
      <DashboardIcon name="filter"/>{expanded?t('Close filters'):filters.length?t('Filters (')+filters.length+')':t('Filters')}
    </button>
    {children}
    {(expanded||filters.length>0)&&<section className="omni-dashboard__exploration" aria-label={t('Exploration filters')}>
      {!!filters.length&&<div style={{display:'flex',flexWrap:'wrap',gap:6}}>
        {filters.map((filter,index)=>{
          const source=catalog.get(filter.source),field=source?.fields.get(filter.field);
          const label=(source?.label??filter.source)+' · '+fieldLabel(source,filter.field)+(filter.operator==='eq'?' = ':' ≠ ')+displayDashboardValue(field,filter.value);
          return <button key={filter.source+'|'+filter.field} type="button" style={{...theme.button,fontSize:12,whiteSpace:'normal',overflowWrap:'anywhere',maxWidth:'100%',textAlign:'left'}} aria-label={(t('Remove filter') + ' ')+label} onClick={()=>onRemove(index)}>{label}{!field?(' ' + t('(field unavailable)')):''} <span aria-hidden="true">×</span></button>;
        })}
        <button type="button" style={theme.button} onClick={onClear}>{t('Clear filters')}</button>
      </div>}
      {expanded&&<div className="omni-dashboard__exploration-fields">
        <label style={{flex:'1 1 155px',fontSize:12,display:'grid',gap:4}}>{t('Object')}<select style={theme.field} value={draft.source} disabled={disabled} onChange={e=>setDraft({...draft,source:e.target.value,field:'',value:''})}><option value="">{t('Select an object')}</option>{sources.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
        <label style={{flex:'1 1 155px',fontSize:12,display:'grid',gap:4}}>{t('Field')}<select style={theme.field} disabled={!source||disabled} value={draft.field} onChange={e=>setDraft({...draft,field:e.target.value,value:''})}><option value="">{t('Select a field')}</option>{[...(source?.fields.values()??[])].map(f=><option key={f.key} value={f.key}>{f.label}</option>)}</select></label>
        <label style={{flex:'0 1 110px',fontSize:12,display:'grid',gap:4}}>{t('Condition')}<select style={theme.field} value={draft.operator} disabled={disabled} onChange={e=>setDraft({...draft,operator:e.target.value==='neq'?'neq':'eq'})}><option value="eq">{t('Include')}</option><option value="neq">{t('Exclude')}</option></select></label>
        <label style={{flex:'1 1 155px',fontSize:12,display:'grid',gap:4}}>{t('Value')}{options.length?<select style={theme.field} value={draft.value} disabled={disabled} onChange={e=>setDraft({...draft,value:e.target.value})}><option value="">{t('Select a value')}</option>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>:<input style={theme.field} maxLength={120} disabled={!selected||disabled} value={draft.value} onChange={e=>setDraft({...draft,value:e.target.value})}/>}</label>
        <button type="button" style={theme.button} disabled={!valid} onClick={()=>{if(onApply(draft.source,[{field:draft.field,operator:draft.operator,value:draft.value.trim()}])){setDraft({...draft,value:''});setExpanded(false);}}}>{t('Apply filter')}</button>
        <span style={{flex:'1 1 100%',fontSize:12,color:theme.muted}}>{t('Applies to all widgets for this object in addition to their saved filters. Up to') + ' '}{MAX_EXPLORATION_FILTERS}{' ' + t('filters, with one value per field.')}</span>
      </div>}
    </section>}
  </>;
}
