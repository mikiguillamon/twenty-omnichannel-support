import type { CSSProperties } from 'react';
import { WIDGET_LABELS, type WidgetKind } from '../lib/dashboard-model.ts';
import type { DashboardSource } from '../lib/dashboard-metadata.ts';

export const widgetTypes = ['kpi','bar','line','donut','area','hour','analysis','text','shortcut'] as const;
type GalleryKind = typeof widgetTypes[number];

const descriptions: Record<GalleryKind,string> = {
  kpi:'Una cifra destacada', bar:'Comparar categorías', line:'Evolución por fecha', donut:'Partes de un total',
  area:'Volumen en el tiempo', hour:'Actividad por hora', analysis:'Combinar métricas', text:'Una nota en el panel', shortcut:'Un enlace de consulta',
};

const icons: Record<GalleryKind,string> = {
  kpi: 'M4 8l3-2v12 M12 9c0-4 8-4 8 0 0 3-7 5-7 9h8',
  bar: 'M4 5v15 M7 7h13 M7 12h8 M7 17h11',
  line: 'M3 17l5-6 4 3 8-10',
  donut: 'M11 3a9 9 0 1 0 10 10h-6a4 4 0 1 1-4-4z M14 3v7h7a9 9 0 0 0-7-7z',
  area: 'M3 19V15l5-6 5 4 8-9v15z',
  hour: 'M3 18v-3 M7 18V9 M11 18V5 M15 18V8 M19 18v-6',
  analysis: 'M4 19V9 M8 19V5 M13 19v-7 M17 19V8 M21 19V3',
  text: 'M4 6h16 M12 6v13 M8 19h8',
  shortcut: 'M13 4h7v7 M20 4l-10 10 M9 6H5v14h14v-5',
};

export function WidgetGallery({sources,sourceKey,onSource,onAdd,onClose,ready,disabled,field,btn,card,accent}:{
  sources:DashboardSource[];sourceKey:string;onSource:(key:string)=>void;onAdd:(kind:WidgetKind)=>void;
  onClose:()=>void;ready:boolean;disabled:boolean;field:CSSProperties;btn:CSSProperties;card:CSSProperties;accent:string;
}){
  const source=sources.find(item=>item.key===sourceKey);
  const fields=[...(source?.fields.values()??[])];
  const hasTime=fields.some(field=>field.kind==='dateTime');
  const hasDate=hasTime||fields.some(field=>field.kind==='date');
  const unavailable=(kind:GalleryKind)=>kind==='hour'&&!hasTime?'Requiere un campo con fecha y hora':
    (kind==='line'||kind==='area')&&!hasDate?'Requiere un campo de fecha':'';
  return <section aria-label="Biblioteca de widgets" style={{...card,display:'grid',gap:12}}>
    <div style={{display:'flex',gap:12,alignItems:'center',justifyContent:'space-between',flexWrap:'wrap'}}>
      <h2 style={{fontSize:16,margin:0}}>Añadir widget</h2>
      <button type="button" style={btn} onClick={onClose}>Cerrar</button>
    </div>
    <label style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:8,fontSize:12}}>Objeto de Twenty
      <select style={{...field,width:'auto',maxWidth:'100%'}} value={sourceKey} disabled={!ready} onChange={event=>onSource(event.target.value)}>
        {!ready&&<option value={sourceKey}>Catálogo no disponible</option>}
        {ready&&sources.map(source=><option key={source.key} value={source.key}>{source.label}</option>)}
      </select>
    </label>
    <div className="omni-dashboard__library" role="group" aria-label="Tipo de widget">
      {widgetTypes.map(kind=><button key={kind} type="button" style={{...btn,display:'flex',alignItems:'center',gap:10,textAlign:'left',minHeight:51}}
        aria-label={'Añadir '+WIDGET_LABELS[kind]} disabled={disabled||Boolean(unavailable(kind))||(!ready&&kind!=='text'&&kind!=='shortcut')} onClick={()=>onAdd(kind)}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={accent} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[kind]}/></svg>
        <span style={{display:'grid',gap:2,minWidth:0}}>
          <strong style={{fontWeight:600}}>{WIDGET_LABELS[kind]}</strong>
          <span style={{fontSize:11,lineHeight:1.3,opacity:0.8}}>{unavailable(kind)||descriptions[kind]}</span>
        </span>
      </button>)}
    </div>
  </section>;
}
