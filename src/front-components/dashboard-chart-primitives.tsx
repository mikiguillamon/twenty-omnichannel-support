import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { DashboardFilter } from '../lib/dashboard-model.ts';
import type { ChartValue } from '../lib/dashboard-chart-scale.ts';
import { chartScale, barGeometry, stackChartValues } from '../lib/dashboard-chart-scale.ts';
import { normalizeChartPresentation, type ChartPresentation } from '../lib/dashboard-advanced-config.ts';

import type { ChartActions } from '../lib/dashboard-exploration.ts';
export type ChartSeries = { label: string; color: string };
export type ChartRow = { key: string; label: string; values: ChartValue[]; filters?: DashboardFilter[] };
export type ChartFormat = (value: ChartValue, column: number, row: number) => string;

const LIGHT = ['#4359C9','#087D83','#A04D17','#963D78','#536F28','#6B50A1','#397294','#A13C3C'];
const DARK = ['#9DAAFF','#63C7C5','#F2B374','#EAA7D4','#B4CF74','#B9A3F4','#85C4E8','#F2A5A5'];
const PALETTES={
  ocean:{light:['#2166A5','#087D83','#4976C5','#427B92','#4056A0','#2D7178','#3869AA','#426A8E'],dark:['#82BCF4','#63C7C5','#9DAAFF','#86D1E6','#A5B6FF','#78DBDC','#91C1F5','#AAD3EA']},
  forest:{light:['#287B55','#60803A','#087D83','#8D6D31','#3D7043','#477D70','#677D26','#34695B'],dark:['#83D4A5','#B4CF74','#63C7C5','#E5CB85','#98D5A1','#A3DACA','#CADC80','#94CBB9']},
  warm:{light:['#A04D17','#963D78','#A13C3C','#86632C','#B04E56','#87558C','#946C32','#A35A30'],dark:['#F2B374','#EAA7D4','#F2A5A5','#E5CB85','#F2A3B4','#D9B3EE','#F0CD83','#F0B18B']},
  mono:{light:['#43566F','#61748D','#35475D','#6D8095','#53657C','#71859B','#3D526B','#657B91'],dark:['#C2D0E0','#9CADC3','#D5DFEC','#869DB8','#B4C7DC','#A7B7CB','#D2E0F2','#91A7BF']},
} as const;
export function chartColor(index: number, dark: boolean, theme:ChartPresentation['palette']='auto') {
  const palette = theme==='auto'?(dark?DARK:LIGHT):PALETTES[theme][dark?'dark':'light'];
  return palette[index % palette.length];
}
const axisLabel = (value:number) => new Intl.NumberFormat('es-ES',{notation:'compact',maximumFractionDigits:2}).format(value);
const neutral = (dark:boolean) => dark ? '#AEBAD1' : '#59687D';
const border = (dark:boolean) => dark ? '#46536A' : '#DCE3ED';

export function CategoryLabel({row,actions}:{row:ChartRow;actions?:ChartActions}){
  if(!actions||!row.filters?.length)return <span style={{overflowWrap:'anywhere'}}>{row.label}</span>;
  const filters=row.filters;
  return <button type="button" aria-label={'Filtrar por '+row.label} title="Filtrar por esta categoría"
    onClick={()=>actions.filter(filters)}
    style={{font:'inherit',color:'inherit',border:0,background:'transparent',padding:'2px 0',minHeight:24,
      textAlign:'inherit',cursor:'pointer',textDecoration:'underline',textDecorationColor:'currentColor',
      textUnderlineOffset:3,overflowWrap:'anywhere'}}>{row.label}</button>;
}

const hiddenText:CSSProperties={position:'absolute',height:1,width:1,overflow:'hidden',clipPath:'inset(50%)',whiteSpace:'nowrap'};
const buttonStyle:CSSProperties={font:'inherit',color:'inherit',background:'transparent',border:'1px solid currentColor',
  borderRadius:5,minHeight:26,padding:'2px 8px',cursor:'pointer'};
const rankPageSize=8;

function useRowPage(rows:ChartRow[],pageSize:number){
  const [requestedPage,setPage]=useState(0);
  const pageCount=Math.max(1,Math.ceil(rows.length/pageSize));
  const page=Math.min(requestedPage,pageCount-1);
  const first=page*pageSize;
  const visibleRows=rows.slice(first,first+pageSize);
  return {page,pageCount,first,visibleRows,setPage};
}

function ChartPager({page,count,first,shown,total,setPage,dark}:{
  page:number;count:number;first:number;shown:number;total:number;setPage:(page:number)=>void;dark:boolean;
}){
  if(count<=1)return null;
  return <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap',fontSize:12,color:neutral(dark)}}>
      <span aria-live="polite">{first+1}–{first+shown} de {total}</span>
      <span style={{display:'flex',gap:6}}>
        <button type="button" style={buttonStyle} disabled={page===0} onClick={()=>setPage(page-1)}>Anterior</button>
        <button type="button" style={buttonStyle} disabled={page+1===count} onClick={()=>setPage(page+1)}>Siguiente</button>
      </span>
    </div>;
}

function ValueLabel({value,text,visible=true}:{value:ChartValue;text:string;visible?:boolean}){
  return <span style={visible?{fontVariantNumeric:'tabular-nums',overflowWrap:'anywhere',fontWeight:600}:hiddenText}>
    {value===null?'Sin valor':text}
  </span>;
}

export function PointDetails({label,value,dark,children}:{label:string;value:string;dark:boolean;children?:ReactNode}){
  const readout=<span>{label} · <strong style={{fontVariantNumeric:'tabular-nums'}}>{value}</strong></span>;
  if(!children)return readout;
  return <details style={{minWidth:0,fontSize:12,color:neutral(dark)}}>
    <summary style={{cursor:'pointer',paddingBlock:4,overflowWrap:'anywhere'}}>
      {readout}<span style={{marginInlineStart:8,textDecoration:'underline',textUnderlineOffset:3}}>Consultar punto</span>
    </summary>
    <div style={{paddingBlock:4}}>{children}</div>
  </details>;
}

function ScaleLabels({min,max,zero,dark}:{min:number;max:number;zero:number;dark:boolean}){
  return <div aria-hidden="true" style={{position:'relative',height:18,color:neutral(dark),fontSize:10,fontVariantNumeric:'tabular-nums'}}>
    <span style={{position:'absolute',left:0}}>{axisLabel(min)}</span>
    {zero>12&&zero<88&&<span style={{position:'absolute',left:zero+'%',transform:'translateX(-50%)'}}>0</span>}
    <span style={{position:'absolute',right:0}}>{axisLabel(max)}</span>
  </div>;
}
export function HorizontalChart({rows,series,format,dark,showLegend=true,muted:customMuted,actions,presentation}:{
  rows:ChartRow[];series:ChartSeries[];format:ChartFormat;dark:boolean;showLegend?:boolean;muted?:string;actions?:ChartActions;presentation?:ChartPresentation;
}){
  const chart=normalizeChartPresentation(presentation);
  const scale=chartScale(rows.flatMap(row=>row.values),chart);
  const {page,pageCount,first,visibleRows,setPage}=useRowPage(rows,rankPageSize);
  const muted=customMuted||neutral(dark),line=border(dark);
  return <div role="group" aria-label="Gráfico de barras" style={{display:'grid',gap:10,minWidth:0}}>
    {series.length>1&&showLegend&&<ChartLegend series={series}/>}
    <ScaleLabels min={scale.min} max={scale.max} zero={scale.zero} dark={dark}/>
    {chart.target!==null&&<span style={{fontSize:12,color:muted}}>Objetivo {axisLabel(chart.target)}</span>}
    {visibleRows.map((row,index)=><div key={row.key} style={{display:'grid',gap:4,minWidth:0}}>
      <div style={{display:'flex',justifyContent:'space-between',gap:10,alignItems:'baseline',fontSize:13,minWidth:0}}>
        <CategoryLabel row={row} actions={actions}/>
        {series.length===1&&<ValueLabel value={row.values[0]} text={format(row.values[0],0,first+index)} visible={chart.values||row.values[0]===null}/>}
      </div>
      {row.values.map((value,column)=>{
        const geometry=barGeometry(value,scale);
        return <div key={column} style={{display:'grid',gap:3}}>
          {series.length>1&&<div style={{display:'flex',justifyContent:'space-between',gap:8,fontSize:12,color:muted}}>
            <span>{series[column].label}</span>
            <ValueLabel value={value} text={format(value,column,first+index)} visible={chart.values||value===null}/>
          </div>}
          <div aria-hidden="true" style={{height:8,position:'relative',background:chart.grid?(dark?'#2B3544':'#F0F2F6'):undefined,borderRadius:2}}>
            <span style={{position:'absolute',top:-2,bottom:-2,left:scale.zero+'%',width:1,background:line}}/>
            {geometry&&geometry.size>0&&<span style={{position:'absolute',left:geometry.start+'%',width:geometry.size+'%',
              top:chart.barStyle==='lollipop'?3:0,height:chart.barStyle==='lollipop'?2:8,background:series[column].color,borderRadius:2}}/>}
            {geometry&&(chart.barStyle==='lollipop'||value===0)&&<span style={{position:'absolute',
              top:1,left:'clamp(3px,'+scale.position(value!)+'%,calc(100% - 3px))',transform:'translateX(-50%)',
              width:6,height:6,borderRadius:'50%',background:series[column].color}}/>}
            {chart.target!==null&&<span style={{position:'absolute',left:scale.position(chart.target)+'%',top:-2,bottom:-2,borderLeft:'2px dashed '+muted}}/>}
          </div>
        </div>;
      })}
    </div>)}
    <ChartPager page={page} count={pageCount} first={first} shown={visibleRows.length} total={rows.length} setPage={setPage} dark={dark}/>
  </div>;
}
export function ChartLegend({series}:{series:ChartSeries[]}){
  return <div style={{display:'flex',flexWrap:'wrap',gap:'6px 14px',fontSize:11}}>
    {series.map((item,index)=><span key={index} style={{display:'inline-flex',alignItems:'center',gap:6,overflowWrap:'anywhere'}}>
      <span aria-hidden="true" style={{width:9,height:9,flexShrink:0,borderRadius:2,background:item.color}}/>{item.label}
    </span>)}
  </div>;
}
export function ColumnChart({rows,series,format,dark,showLegend=true,actions,presentation}:{
  rows:ChartRow[];series:ChartSeries[];format:ChartFormat;dark:boolean;showLegend?:boolean;actions?:ChartActions;presentation?:ChartPresentation;
}){
  const chart=normalizeChartPresentation(presentation);
  const scale=chartScale(rows.flatMap(row=>row.values),chart);
  const hourly=series.length===1&&rows.length>12&&rows.every(row=>/^\d{2}:00$/.test(row.label));
  const {page,pageCount,first,visibleRows,setPage}=useRowPage(rows,hourly?24:series.length>3?3:6);
  const [hour,setHour]=useState('');
  const chosenHour=rows.findIndex(row=>row.key===hour);
  const selectedHour=chosenHour>=0?chosenHour:Math.max(0,rows.findIndex(row=>row.values[0]!==null));
  return <div style={{display:'grid',gap:9,minWidth:0}}>
    {series.length>1&&showLegend&&<ChartLegend series={series}/>}
    {chart.target!==null&&<span style={{fontSize:12,color:neutral(dark)}}>Objetivo {axisLabel(chart.target)}</span>}
    <div style={{display:'grid',gridTemplateColumns:'auto minmax(0,1fr)',gap:7,minWidth:0}}>
      <div aria-hidden="true" style={{height:132,position:'relative',minWidth:24,color:neutral(dark),fontSize:11,textAlign:'end',fontVariantNumeric:'tabular-nums'}}>
        <span>{axisLabel(scale.max)}</span>
        {scale.zero>10&&scale.zero<90&&<span style={{position:'absolute',bottom:scale.zero+'%',right:0,transform:'translateY(50%)'}}>0</span>}
        <span style={{position:'absolute',bottom:0,right:0}}>{axisLabel(scale.min)}</span>
      </div>
      <div role="group" aria-label="Gráfico de columnas" style={{minWidth:0,display:'grid',
        gridTemplateColumns:'repeat('+Math.max(1,visibleRows.length)+',minmax(0,1fr))',gap:hourly?1:4}}>
        {visibleRows.map((row,index)=><div key={row.key} style={{display:'grid',alignContent:'start',gap:6,minWidth:0}}>
          <div style={{height:132,display:'flex',gap:1,position:'relative'}}>
            {chart.grid&&[0,50,100].map(tick=><span key={tick} aria-hidden="true" style={{position:'absolute',bottom:tick+'%',left:0,right:0,borderTop:'1px solid '+border(dark)}}/>)}
            <span aria-hidden="true" style={{position:'absolute',bottom:scale.zero+'%',left:0,right:0,height:1,background:neutral(dark)}}/>
            {chart.target!==null&&<span aria-hidden="true" style={{position:'absolute',bottom:scale.position(chart.target)+'%',left:0,right:0,borderTop:'2px dashed '+neutral(dark),zIndex:2}}/>}
            {row.values.map((value,column)=>{
              const geometry=barGeometry(value,scale),text=value===null?'Sin valor':format(value,column,first+index);
              return <div key={column} role="img" title={series[column].label+' · '+text} aria-label={row.label+' · '+series[column].label+' · '+text}
                style={{flex:1,position:'relative',minWidth:0}}>
                {geometry&&<span aria-hidden="true" style={{position:'absolute',bottom:geometry.start+'%',height:geometry.size===0?2:geometry.size+'%',
                  left:'10%',right:'10%',background:series[column].color,borderRadius:2}}/>}
              </div>;
            })}
          </div>
          {hourly?<span aria-hidden="true" style={{fontSize:10,color:neutral(dark)}}>{index%6===0?row.label.slice(0,2):''}</span>
            :<div style={{display:'grid',textAlign:'center',gap:2,fontSize:11}}>
              <CategoryLabel row={row} actions={actions}/>
              {series.length===1&&<ValueLabel value={row.values[0]} text={format(row.values[0],0,first+index)} visible={chart.values||row.values[0]===null}/>}
            </div>}
        </div>)}
      </div>
    </div>
    {hourly&&<PointDetails label={rows[selectedHour].label} value={rows[selectedHour].values[0]===null?'Sin valor':format(rows[selectedHour].values[0],0,selectedHour)} dark={dark}>
      <select aria-label="Consultar valor por hora" value={rows[selectedHour].key}
        onChange={event=>setHour(event.target.value)} style={{maxWidth:'100%',font:'inherit',color:'inherit',background:'transparent',padding:4,borderRadius:4,border:'1px solid '+border(dark)}}>
        {rows.map((row,index)=><option key={row.key} value={row.key}>{row.label} · {row.values[0]===null?'Sin valor':format(row.values[0],0,index)}</option>)}
      </select>
    </PointDetails>}
    <ChartPager page={page} count={pageCount} first={first} shown={visibleRows.length} total={rows.length} setPage={setPage} dark={dark}/>
  </div>;
}

export function StackedChart({rows,series,format,dark,percent,showLegend=true,actions}:{rows:ChartRow[];series:ChartSeries[];format:ChartFormat;dark:boolean;percent:boolean;showLegend?:boolean;actions?:ChartActions}){
  const stacks=stackChartValues(rows.map(row=>row.values),percent);
  if(!stacks)return <HorizontalChart rows={rows} series={series} format={format} dark={dark} showLegend={showLegend} actions={actions}/>;
  const scale=chartScale(stacks.flatMap(row=>row.map(segment=>segment.end)),percent?{maximum:100}:{});
  return <div role="group" aria-label={percent?'Barras apiladas al 100 %':'Barras apiladas'} style={{display:'grid',gap:12,minWidth:0}}>
    {showLegend&&<ChartLegend series={series}/>}
    <div style={{display:'flex',justifyContent:'space-between',fontSize:11,color:neutral(dark)}}><span>0</span><span>{percent?'100 %':axisLabel(scale.max)}</span></div>
    {rows.map((row,index)=><div key={row.key} style={{display:'grid',gap:5}}>
      <div style={{fontSize:12}}><CategoryLabel row={row} actions={actions}/></div>
      <div style={{position:'relative',height:22,background:dark?'#303B4B':'#EFF2F6',borderRadius:4,overflow:'hidden'}}>{stacks[index].map((segment,column)=><span key={column} title={series[column].label+': '+format(row.values[column],column,index)+(percent?' · '+(segment.end-segment.start).toFixed(1)+' %':'')} style={{position:'absolute',left:scale.position(segment.start)+'%',width:(scale.position(segment.end)-scale.position(segment.start))+'%',height:'100%',background:series[column].color,borderRight:segment.end>segment.start?'1px solid '+(dark?'#252D38':'#FFFFFF'):undefined}}/>)}</div>
      <div style={{display:'flex',gap:'4px 12px',flexWrap:'wrap',fontSize:11,color:neutral(dark)}}>{row.values.map((value,column)=><span key={column}>{series[column].label}: {format(value,column,index)}</span>)}</div>
    </div>)}
  </div>;
}

export function HourHeatmap({rows,series,format,dark,presentation}:{rows:ChartRow[];series:ChartSeries[];format:ChartFormat;dark:boolean;presentation?:ChartPresentation}){
  const chart=normalizeChartPresentation(presentation);
  const scale=chartScale(rows.flatMap(row=>row.values),chart);
  const color=series[0]?.color||chartColor(0,dark,chart.palette);
  return <div role="group" aria-label="Actividad por hora" style={{display:'grid',gap:8}}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(54px,1fr))',gap:5}}>
      {rows.map((row,index)=>{
        const value=row.values[0],geometry=barGeometry(value,scale);
        return <div key={row.key} title={row.label+': '+format(value,0,index)} style={{position:'relative',minHeight:46,display:'grid',placeItems:'center',alignContent:'center',gap:2,border:'1px solid '+border(dark),borderRadius:5,overflow:'hidden'}}>
          {geometry&&<span aria-hidden="true" style={{position:'absolute',inset:0,background:color,opacity:.07+.26*geometry.size/100}}/>}
          <span style={{position:'relative',fontSize:11}}>{row.label}</span><strong style={{position:'relative',fontSize:12,fontVariantNumeric:'tabular-nums'}}>{value===null?'Sin valor':format(value,0,index)}</strong>
        </div>;
      })}
    </div>
    <div style={{display:'flex',alignItems:'center',gap:6,fontSize:11,color:neutral(dark)}}><span>Magnitud baja</span>{[.07,.15,.23,.33].map(opacity=><span key={opacity} style={{width:15,height:12,background:color,opacity,border:'1px solid '+border(dark)}}/>)}<span>Alta</span></div>
  </div>;
}
