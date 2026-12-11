import { t } from 'twenty-sdk/front-component';
import { useState, type CSSProperties } from 'react';
import { NAVIGATION_ICONS, type NavigationIcon } from '../lib/navigation-icons.ts';

export function NavigationIconPreview({value,size=20}:{value:string;size?:number}){
  const icon=NAVIGATION_ICONS.find(item=>item.id===value);
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={icon?.path??'M4 4h16v16H4z M8 8h8v8H8z'}/></svg>;
}
export function NavigationIconPicker({value,onChange,disabled=false,field,btn,accent='#5363E9'}:{value:string;onChange:(value:NavigationIcon)=>void;disabled?:boolean;field:CSSProperties;btn:CSSProperties;accent?:string}){
  const [search,setSearch]=useState('');
  const normalize=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const term=normalize(search.trim());
  const matches=NAVIGATION_ICONS.filter(item=>normalize(t(item.label)+' '+item.id).includes(term));
  const selected=NAVIGATION_ICONS.find(item=>item.id===value);
  return <div role="group" aria-label={t('Shortcut icon')} style={{display:'grid',gap:8}}>
    <label style={{fontSize:12,display:'grid',gap:4}}>{t('Search icons')}<input value={search} disabled={disabled} onChange={event=>setSearch(event.target.value)} style={field} placeholder={t('Activity, people, email…')}/></label>
    <div style={{display:'flex',gap:7,alignItems:'center',fontSize:12}}><NavigationIconPreview value={value}/>{selected?t(selected.label):(value?t('Current icon (keep)'):t('Default icon'))}</div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(78px,1fr))',gap:6,maxHeight:240,overflow:'auto',padding:3}}>
      {matches.map(item=><button key={item.id} type="button" disabled={disabled} aria-pressed={value===item.id} aria-label={t(item.label)} title={item.id}
        onClick={()=>onChange(item.id)} style={{...btn,display:'grid',justifyItems:'center',alignContent:'center',gap:4,minHeight:52,fontSize:10,...(value===item.id?{borderColor:accent,outline:'1px solid '+accent}:{})}}>
        <NavigationIconPreview value={item.id}/><span style={{overflowWrap:'anywhere'}}>{t(item.label)}</span>
      </button>)}
    </div>
    {!matches.length&&<p role="status" style={{fontSize:12,margin:0}}>{t('No icons match the search.')}</p>}
  </div>;
}
