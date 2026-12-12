import { t } from 'twenty-sdk/front-component';
import { useState, type CSSProperties } from 'react';
import { NAVIGATION_ICONS, type NavigationIcon } from '../lib/navigation-icons.ts';

export function NavigationIconPreview({value,size=20}:{value:string;size?:number}){
  const icon=NAVIGATION_ICONS.find(item=>item.id===value);
  return <svg style={{flex: 'none'}} aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={icon?.path??'M4 4h16v16H4z M8 8h8v8H8z'}/></svg>;
}
export function NavigationIconPicker({value,onChange,disabled=false,field,btn,accent='var(--omni-accent, #5363E9)'}:{value:string;onChange:(value:NavigationIcon)=>void;disabled?:boolean;field:CSSProperties;btn:CSSProperties;accent?:string}){
  const [search,setSearch]=useState('');
  const normalize=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const term=normalize(search.trim());
  const matches=NAVIGATION_ICONS.filter(item=>normalize(t(item.label)+' '+item.id).includes(term));
  const selected=NAVIGATION_ICONS.find(item=>item.id===value);
  return <div role="group" aria-label={t('Shortcut icon')} style={{display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', minWidth: 0, gap: 8}}>
    <label style={{fontSize: 13, fontWeight: 550, display: 'grid', gap: 4, minWidth: 0}}>
      {t('Search icons')}
      <input value={search} disabled={disabled} onChange={event => setSearch(event.target.value)}
        style={{ ...field, minWidth: 0 }} placeholder={t('Activity, people, email…')}/>
    </label>
    <div style={{display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, overflowWrap: 'anywhere'}}>
      <NavigationIconPreview value={value}/>{selected ? t(selected.label) : value ? t('Current icon (keep)') : t('Default icon')}
    </div>
    {matches.length > 0 ? <div style={{
      display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 106px), 1fr))',
      gap: 8, maxHeight: 216, overflow: 'auto', padding: 4, scrollPadding: 4, boxSizing: 'border-box',
    }}>
      {matches.map(item => <button key={item.id} type="button" disabled={disabled} aria-pressed={value === item.id}
        aria-label={t(item.label)} title={item.id} onClick={() => onChange(item.id)} style={{
          ...btn, display: 'grid', justifyItems: 'center', alignContent: 'center', gap: 4, minWidth: 0,
          minHeight: 64, padding: '8px 4px', fontSize: 12, lineHeight: 1.3,
          ...(value === item.id ? {
            borderColor: accent, fontWeight: 650, background: 'var(--omni-hover, var(--omni-selected))',
          } : {}),
        }}>
        <NavigationIconPreview value={item.id}/><span style={{overflowWrap: 'anywhere'}}>{t(item.label)}</span>
      </button>)}
    </div> : <p role="status" style={{fontSize: 13, margin: 0}}>{t('No icons match the search.')}</p>}
  </div>;
}
