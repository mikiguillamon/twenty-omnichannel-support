import { useState } from 'react';
import { copyToClipboard } from 'twenty-sdk/front-component';
import { dashboardCsv, type ChartActions } from '../lib/dashboard-exploration.ts';
import type { DashboardFilter } from '../lib/dashboard-model.ts';
import type { ChartValue } from '../lib/dashboard-chart-scale.ts';
import { chartScale, barGeometry } from '../lib/dashboard-chart-scale.ts';

export type ChartSeries = { label: string; color: string };
export type ChartRow = { key: string; label: string; values: ChartValue[]; filters?: DashboardFilter[] };
export type ChartFormat = (value: ChartValue, column: number, row: number) => string;

const LIGHT = ['#4359C9','#087D83','#A04D17','#963D78','#536F28','#6B50A1','#397294','#A13C3C'];
const DARK = ['#9DAAFF','#63C7C5','#F2B374','#EAA7D4','#B4CF74','#B9A3F4','#85C4E8','#F2A5A5'];
export function chartColor(index: number, dark: boolean) {
  const palette = dark ? DARK : LIGHT;
  return palette[index % palette.length];
}
const axisLabel = (value:number) => new Intl.NumberFormat('es-ES',{notation:'compact',maximumFractionDigits:2}).format(value);
const neutral = (dark:boolean) => dark ? '#AEBAD1' : '#59687D';
const border = (dark:boolean) => dark ? '#46536A' : '#DCE3ED';

function CategoryLabel({row,actions,dark}:{row:ChartRow;actions?:ChartActions;dark:boolean}){
  return actions&&row.filters?.length?<button type="button" title="Filtrar dashboard por esta categoría" aria-label={'Filtrar por '+row.label} onClick={()=>actions.filter(row.filters!)} style={{background:'transparent',color:'inherit',font:'inherit',border:0,padding:'4px 0',minHeight:24,cursor:'pointer',textAlign:'inherit',textDecoration:'underline',textUnderlineOffset:3,overflowWrap:'anywhere'}}>{row.label}</button>:<span style={{overflowWrap:'anywhere'}}>{row.label}</span>;
}
export function ChartDataTable({rows,series,format,dark,collapsible=false,actions,exportRows}:{
  rows:ChartRow[];series:ChartSeries[];format:ChartFormat;dark:boolean;collapsible?:boolean;actions?:ChartActions;exportRows?:ChartRow[];
}) {
  const [feedback,setFeedback]=useState('');
  const hasActions=Boolean(actions&&rows.some(row=>row.filters?.length));
  function copyCsv(){
    const all=exportRows??rows;
    const csv=dashboardCsv(['Grupo / campo',...series.map(item=>item.label)],all.map(row=>[row.label,...row.values]));
    void copyToClipboard(csv).then(()=>setFeedback('CSV copiado al portapapeles.')).catch(()=>setFeedback('No se pudo copiar el CSV.'));
  }
  const table=<div style={{display:'grid',gap:6,minWidth:0}}><div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}><button type="button" onClick={copyCsv} style={{fontSize:12,color:'inherit',background:'transparent',border:'1px solid '+border(dark),borderRadius:5,padding:'5px 8px',cursor:'pointer',minHeight:26}}>Copiar CSV</button><span role="status" style={{fontSize:11}}>{feedback}</span></div><div style={{overflow:'auto',maxHeight:420,minWidth:0}}>
    <table style={{borderCollapse:'collapse',width:'100%',fontSize:12,fontVariantNumeric:'tabular-nums'}}>
      <thead><tr><th scope="col" style={{textAlign:'start',padding:'8px 6px',borderBottom:'1px solid '+border(dark)}}>Grupo / campo</th>
        {series.map((item,index)=><th key={index} scope="col" style={{textAlign:'end',padding:'8px 6px',borderBottom:'1px solid '+border(dark)}}>{item.label}</th>)}{hasActions&&<th scope="col" style={{padding:6}}>Registros</th>}</tr></thead>
      <tbody>{rows.map((row,index)=><tr key={row.key}>
        <th scope="row" style={{fontWeight:500,textAlign:'start',padding:'8px 6px',borderBottom:'1px solid '+border(dark),overflowWrap:'anywhere'}}><CategoryLabel row={row} actions={actions} dark={dark}/></th>
        {row.values.map((value,column)=><td key={column} style={{textAlign:'end',padding:'8px 6px',borderBottom:'1px solid '+border(dark),whiteSpace:'nowrap'}}>{format(value,column,index)}</td>)}
        {hasActions&&<td style={{padding:6,textAlign:'end'}}>{row.filters?.length&&<button type="button" aria-label={'Ver registros de '+row.label} onClick={()=>actions?.records(row.filters!)} style={{fontSize:12,color:'inherit',background:'transparent',border:'1px solid '+border(dark),borderRadius:5,padding:'4px 7px',minHeight:24,cursor:'pointer'}}>Ver</button>}</td>}
      </tr>)}</tbody>
    </table>
  </div></div>;
  return collapsible?<details style={{fontSize:12,color:neutral(dark),minWidth:0}}><summary style={{cursor:'pointer',paddingBlock:6}}>Ver datos en tabla</summary>{table}</details>:table;
}

function ScaleLabels({min,max,zero,dark}:{min:number;max:number;zero:number;dark:boolean}){
  return <div aria-hidden="true" style={{position:'relative',height:18,color:neutral(dark),fontSize:10,fontVariantNumeric:'tabular-nums'}}>
    <span style={{position:'absolute',left:0}}>{axisLabel(min)}</span>
    {zero>12&&zero<88&&<span style={{position:'absolute',left:zero+'%',transform:'translateX(-50%)'}}>0</span>}
    <span style={{position:'absolute',right:0}}>{axisLabel(max)}</span>
  </div>;
}
export function HorizontalChart({rows,series,format,dark,showLegend=true,muted:customMuted,actions}:{
  rows:ChartRow[];series:ChartSeries[];format:ChartFormat;dark:boolean;showLegend?:boolean;muted?:string;actions?:ChartActions;
}){
  const scale=chartScale(rows.flatMap(row=>row.values));
  const muted=customMuted||neutral(dark),line=border(dark);
  return <div role="group" aria-label="Gráfico de barras" style={{display:'grid',gap:12,minWidth:0}}>
    {series.length>1&&showLegend&&<ChartLegend series={series}/>}
    <ScaleLabels min={scale.min} max={scale.max} zero={scale.zero} dark={dark}/>
    {rows.map((row,index)=><div key={row.key} style={{display:'grid',gap:6,minWidth:0}}>
      <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'baseline',fontSize:12}}>
        <span style={{fontWeight:series.length>1?600:400,overflowWrap:'anywhere',minWidth:0}}><CategoryLabel row={row} actions={actions} dark={dark}/></span>
        {series.length===1&&<strong style={{fontWeight:600,whiteSpace:'nowrap',fontVariantNumeric:'tabular-nums'}}>{format(row.values[0],0,index)}</strong>}
      </div>
      {row.values.map((value,column)=>{
        const geometry=barGeometry(value,scale);
        return <div key={column} style={{display:'grid',gap:3}}>
          {series.length>1&&<div style={{display:'flex',justifyContent:'space-between',gap:8,fontSize:11,color:muted}}><span style={{overflowWrap:'anywhere'}}>{series[column].label}</span><strong style={{fontVariantNumeric:'tabular-nums',whiteSpace:'nowrap'}}>{format(value,column,index)}</strong></div>}
          <div aria-hidden="true" style={{height:11,position:'relative',background:dark?'#303B4B':'#EFF2F6',borderRadius:3}}>
            <div style={{position:'absolute',top:0,bottom:0,left:scale.zero+'%',width:1,background:line}}/>
            {geometry&&geometry.size>0&&<div style={{position:'absolute',left:geometry.start+'%',width:geometry.size+'%',height:'100%',background:series[column].color,borderRadius:2}}/>}
          </div>
        </div>;
      })}
    </div>)}
  </div>;
}
export function ChartLegend({series}:{series:ChartSeries[]}){
  return <div style={{display:'flex',flexWrap:'wrap',gap:'6px 14px',fontSize:11}}>
    {series.map((item,index)=><span key={index} style={{display:'inline-flex',alignItems:'center',gap:6,overflowWrap:'anywhere'}}>
      <span aria-hidden="true" style={{width:9,height:9,flexShrink:0,borderRadius:2,background:item.color}}/>{item.label}
    </span>)}
  </div>;
}
export function ColumnChart({rows,series,format,dark,showLegend=true,actions}:{
  rows:ChartRow[];series:ChartSeries[];format:ChartFormat;dark:boolean;showLegend?:boolean;actions?:ChartActions;
}){
  const scale=chartScale(rows.flatMap(row=>row.values));
  const groupWidth=Math.max(54,series.length*38);
  return <div style={{display:'grid',gap:9,minWidth:0}}>
    {series.length>1&&showLegend&&<ChartLegend series={series}/>}
    <div style={{display:'flex',gap:6,minWidth:0}}>
      <div aria-hidden="true" style={{height:160,flex:'0 0 42px',position:'relative',color:neutral(dark),fontSize:10,textAlign:'end',fontVariantNumeric:'tabular-nums'}}>
        <span style={{position:'absolute',top:0,right:0}}>{axisLabel(scale.max)}</span>
        {scale.zero>10&&scale.zero<90&&<span style={{position:'absolute',bottom:scale.zero+'%',right:0,transform:'translateY(50%)'}}>0</span>}
        <span style={{position:'absolute',bottom:0,right:0}}>{axisLabel(scale.min)}</span>
      </div>
      <div style={{overflowX:'auto',flex:1,minWidth:0}}>
        <div role="group" aria-label="Gráfico de columnas" style={{display:'grid',gridTemplateColumns:'repeat('+rows.length+',minmax('+groupWidth+'px,1fr))',gap:8,minWidth:rows.length*groupWidth}}>
          {rows.map((row,index)=><div key={row.key} style={{display:'grid',gap:5,alignContent:'start',minWidth:0}}>
            <div style={{height:160,display:'flex',gap:3,position:'relative',borderBlockEnd:'1px solid '+border(dark)}}>
              <div aria-hidden="true" style={{position:'absolute',bottom:scale.zero+'%',left:0,right:0,height:1,background:neutral(dark)}}/>
              {row.values.map((value,column)=>{
                const geometry=barGeometry(value,scale),text=format(value,column,index);
                return <div key={column} title={series[column].label+': '+text} aria-label={row.label+' · '+series[column].label+': '+text} style={{flex:1,position:'relative',minWidth:0}}>
                  {geometry&&geometry.size>0&&<div aria-hidden="true" style={{position:'absolute',bottom:geometry.start+'%',height:geometry.size+'%',left:'14%',right:'14%',background:series[column].color,borderRadius:2}}/>}
                </div>;
              })}
            </div>
            <span style={{fontSize:11,textAlign:'center',overflowWrap:'anywhere'}}><CategoryLabel row={row} actions={actions} dark={dark}/></span>
            {series.length===1&&<strong style={{fontSize:11,textAlign:'center',fontVariantNumeric:'tabular-nums'}}>{format(row.values[0],0,index)}</strong>}
          </div>)}
        </div>
      </div>
    </div>
  </div>;
}
