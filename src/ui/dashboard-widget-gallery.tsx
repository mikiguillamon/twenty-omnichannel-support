import { t } from 'twenty-sdk/front-component';
import type { CSSProperties } from 'react';
import { isDataWidget, WIDGET_LABELS, type WidgetKind } from '../lib/dashboard-model.ts';
import type { DashboardSource } from '../lib/dashboard-metadata.ts';

export const widgetTypes = ['kpi','bar','line','donut','area','hour','analysis','answers','text','shortcut','links'] as const;
type GalleryKind = typeof widgetTypes[number];

const descriptions: Record<GalleryKind,string> = {
  kpi:'A headline figure', bar:'Compare categories', line:'Trends by date', donut:'Parts of a whole',
  area:'Volume over time', hour:'Hourly activity', analysis:'Combine metrics', text:'A note on the dashboard', shortcut:'A view link',
  answers:'Distinct values in a field', links:'Links with a title and optional icon',
};

function WidgetSample({kind,accent}:{kind:GalleryKind;accent:string}){
  const baselines=<path d="M12 16h92M12 29h92M12 42h92" stroke={accent} opacity=".18"/>;
  const bars=(heights:number[])=>heights.map((height,i)=><rect key={i} x={16+14*i} y={42-height}
    width="9" height={height} rx="2" fill={accent} opacity={i===2?1:.55}/>);
  const trend='M12 37 C23 35 25 24 34 25 S46 33 53 24 64 13 73 18 86 13 103 10';
  return <svg viewBox="0 0 116 52" fill="none" aria-hidden="true">
    {kind==='kpi'&&<><path d="M16 12h26" stroke={accent} strokeWidth="3" opacity=".3"/>
      <path d="M16 24h45v13H16z" fill={accent}/><path d="M68 29h20" stroke={accent} strokeWidth="4" opacity=".28"/></>}
    {kind==='bar'&&[73,40,58].map((width,i)=><rect key={i} x="16" y={11+i*12} width={width} height="7" rx="2" fill={accent} opacity={1-i*.22}/>)}
    {(kind==='line'||kind==='area')&&<>{baselines}
      {kind==='area'&&<path d={trend+'V42H12Z'} fill={accent} opacity=".17"/>}
      <path d={trend} stroke={accent} strokeWidth="2.5" strokeLinecap="round"/></>}
    {kind==='donut'&&<><circle cx="38" cy="26" r="15" stroke={accent} opacity=".23" strokeWidth="8"/>
      <path d="M38 11a15 15 0 1 1-15 15" stroke={accent} strokeWidth="8" strokeLinecap="round"/>
      <path d="M68 17h27m-27 9h20m-20 9h14" stroke={accent} strokeWidth="3" opacity=".5" strokeLinecap="round"/></>}
    {kind==='hour'&&<>{baselines}{bars([7,13,31,20,27,9])}</>}
    {kind==='analysis'&&<>{baselines}{bars([14,25,33,19,27,15])}
      <path d="M12 31 33 29 51 18 70 23 104 9" stroke={accent} strokeWidth="2"/></>}
    {kind==='text'&&<path d="M16 14h35M16 25h82M16 36h58" stroke={accent} strokeWidth="4" strokeLinecap="round" opacity=".66"/>}
    {kind==='answers'&&<><path d="M26 14h64m-64 12h74m-74 12h53" stroke={accent} strokeWidth="2.5" strokeLinecap="round"/>
      {[14,26,38].map(y=><circle key={y} cx="17" cy={y} r="2" fill={accent}/>)}</>}
    {kind==='shortcut'&&<path d="M57 15h15v15m0-15L53 34m8-18H42v23h24" stroke={accent} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>}
    {kind==='links'&&<><path d="M28 17h59m-59 18h47" stroke={accent} strokeWidth="2.5" strokeLinecap="round"/>
      <path d="M13 21l8-8m-8 22l8-8" transform="translate(0 1)" stroke={accent} strokeWidth="3" strokeLinecap="round"/></>}
  </svg>;
}

export function WidgetGallery({sources,sourceKey,onSource,onAdd,onClose,ready,disabled,field,btn,card,accent}:{
  sources:DashboardSource[];sourceKey:string;onSource:(key:string)=>void;onAdd:(kind:WidgetKind)=>void;
  onClose:()=>void;ready:boolean;disabled:boolean;field:CSSProperties;btn:CSSProperties;card:CSSProperties;accent:string;
}){
  const source=sources.find(item=>item.key===sourceKey);
  const fields=[...(source?.fields.values()??[])];
  const hasTime=fields.some(field=>field.kind==='dateTime');
  const hasDate=hasTime||fields.some(field=>field.kind==='date');
  const unavailable=(kind:GalleryKind)=>kind==='hour'&&!hasTime?t('Requires a date and time field'):
    (kind==='line'||kind==='area')&&!hasDate?t('Requires a date field'):kind==='answers'&&!fields.length?t('Requires an available field'):'';
  return <section aria-label={t('Widget library')} style={{...card,display:'grid',gap:16,padding:'clamp(12px,2vw,22px)'}}>
    <header style={{display:'flex',gap:10,alignItems:'flex-start',justifyContent:'space-between',flexWrap:'wrap'}}>
      <div>
        <h2 style={{fontSize:20,margin:0}}>{t('Choose a visualization')}</h2>
        <p style={{fontSize:12,margin:'5px 0 0',color:'var(--omni-muted)'}}>{t('Select the object you want to analyze.')}</p>
      </div>
      <button type="button" style={btn} onClick={onClose}>{t('Back to canvas')}</button>
    </header>
    <label style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:8,fontSize:12,fontWeight:550}}>{t('Twenty object')}<select style={{...field,width:'auto',maxWidth:'100%'}} value={sourceKey} disabled={!ready} onChange={event=>onSource(event.target.value)}>
        {!ready&&<option value={sourceKey}>{t('Catalog unavailable')}</option>}
        {ready&&sources.map(source=><option key={source.key} value={source.key}>{source.label}</option>)}
      </select>
    </label>
    <div className="omni-dashboard__library" role="group" aria-label={t('Widget type')}>
      {widgetTypes.map(kind=><button key={kind} type="button"
        style={{...btn,display:'grid',alignContent:'start',gap:7,textAlign:'left',minHeight:108,padding:10}}
        aria-label={(t('Add') + ' ')+t(WIDGET_LABELS[kind])} disabled={disabled||Boolean(unavailable(kind))||(!ready&&isDataWidget(kind))}
        onClick={()=>onAdd(kind)}>
        <div style={{background:'var(--omni-hover)',borderRadius:5,display:'grid',placeItems:'center'}}><WidgetSample kind={kind} accent={accent}/></div>
        <span style={{display:'grid',gap:3,minWidth:0}}>
          <strong style={{fontWeight:650}}>{t(WIDGET_LABELS[kind])}</strong>
          <span style={{fontSize:11,lineHeight:1.35,color:'var(--omni-muted)'}}>{unavailable(kind)||t(descriptions[kind])}</span>
        </span>
      </button>)}
    </div>
  </section>;
}
