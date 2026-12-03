import { useState } from 'react';
import { ticks } from 'd3-array';
import type { CSSProperties, ReactNode } from 'react';
import type { DashboardFilter } from '../lib/dashboard-model.ts';
import type { ChartValue } from '../lib/dashboard-chart-scale.ts';
import { chartScale, barGeometry, stackChartValues } from '../lib/dashboard-chart-scale.ts';
import { normalizeChartPresentation, type ChartPresentation } from '../lib/dashboard-advanced-config.ts';

import type { ChartActions } from '../lib/dashboard-exploration.ts';
export type ChartSeries = { label: string; color: string };
export type ChartRow = { key: string; label: string; values: ChartValue[]; filters?: DashboardFilter[]; color?: string };
export type ChartFormat = (value: ChartValue, column: number, row: number) => string;

const LIGHT = ['#315EAF','#007B72','#98590D','#834D9A','#577333','#A14267','#406F89','#A04738'];
const DARK = ['#98BAFF','#65CDC2','#F1BE80','#D7A7ED','#B4CF74','#F2A5C2','#96CCDA','#F6AB99'];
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
const axisFormat = new Intl.NumberFormat('es-ES',{notation:'compact',maximumFractionDigits:3});
export const axisLabel = (value:number) => axisFormat.format(value);
export function chartTicks(scale: ReturnType<typeof chartScale>, count: number, wholeValues = false): number[] {
  const density=wholeValues?Math.min(count,Math.max(1,Math.floor(scale.max-scale.min))):count;
  const values = ticks(scale.min, scale.max, density);
  return values.length >= 2 ? values : [scale.min, scale.max];
}
const neutral = (dark:boolean) => dark ? '#AEBAD1' : '#59687D';
const border = (dark:boolean) => dark ? '#46536A' : '#DCE3ED';

export function CategoryLabel({row,actions,onHighlight}:{row:ChartRow;actions?:ChartActions;onHighlight?:(active:boolean)=>void}){
  if(!actions||!row.filters?.length)return <span style={{overflowWrap:'anywhere'}}>{row.label}</span>;
  const filters=row.filters;
  return <button type="button" aria-label={'Filtrar por '+row.label} title="Filtrar por esta categoría"
    onClick={()=>actions.filter(filters)} onFocus={()=>onHighlight?.(true)} onBlur={()=>onHighlight?.(false)}
    style={{font:'inherit',color:'inherit',border:0,background:'transparent',padding:'2px 0',minHeight:24,
      textAlign:'inherit',cursor:'pointer',textDecoration:'underline',textDecorationColor:'currentColor',
      textUnderlineOffset:3,overflowWrap:'anywhere'}}>{row.label}</button>;
}

const hiddenText:CSSProperties={position:'absolute',height:1,width:1,overflow:'hidden',clipPath:'inset(50%)',whiteSpace:'nowrap'};
const buttonStyle:CSSProperties={font:'inherit',color:'inherit',background:'transparent',border:'1px solid currentColor',
  borderRadius:5,minHeight:26,padding:'2px 8px',cursor:'pointer'};
const rankPageSize=5;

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

export function HorizontalChart({rows,series,format,dark,showLegend=true,muted:customMuted,actions,presentation}:{
  rows:ChartRow[];series:ChartSeries[];format:ChartFormat;dark:boolean;showLegend?:boolean;muted?:string;actions?:ChartActions;presentation?:ChartPresentation;
}){
  const chart=normalizeChartPresentation(presentation);
  const scale=chartScale(rows.flatMap(row=>row.values),chart);
  const {page,pageCount,first,visibleRows,setPage}=useRowPage(rows,series.length>1?3:rankPageSize);
  const muted=customMuted||neutral(dark),line=border(dark);
  return <div role="group" aria-label="Gráfico de barras" className="omni-chart-ranking">
    {series.length>1&&showLegend&&<ChartLegend series={series}/>}
    {chart.target!==null&&<span className="omni-chart-target">Objetivo {axisLabel(chart.target)}</span>}
    {visibleRows.map((row,index)=>{
      const filters=row.filters;
      const interact=Boolean(actions&&filters?.length);
      const label=series.length>1?row.label:row.label+' · '+format(row.values[0],0,first+index);
      const content=<>
        <span className="omni-chart-ranking__name" title={row.label}>{row.label}</span>
        <span className="omni-chart-ranking__tracks">{row.values.map((value,column)=>{
          const geometry=barGeometry(value,scale);
          const color=row.color||series[column].color;
          return <span key={column} className="omni-chart-ranking__track-group">
            {series.length>1&&<span style={{color:muted}}>{series[column].label}</span>}
            <span className="omni-chart-ranking__track" aria-hidden="true"
              style={{background:chart.grid?(dark?'#303D4C':'#E9EFF6'):undefined}}>
              {scale.min<0&&<span style={{position:'absolute',insetBlock:0,left:scale.zero+'%',width:1,background:line}}/>}
              {geometry&&geometry.size>0&&<span className="omni-chart-ranking__bar"
                style={{left:geometry.start+'%',width:geometry.size+'%',background:color,
                  height:chart.barStyle==='lollipop'?2:undefined}}/>}
              {geometry&&(chart.barStyle==='lollipop'||value===0)&&<span className="omni-chart-ranking__mark"
                style={{left:'clamp(3px,'+scale.position(value!)+'%,calc(100% - 3px))',background:color}}/>}
              {chart.target!==null&&<span style={{position:'absolute',left:scale.position(chart.target)+'%',insetBlock:-3,borderLeft:'1px dashed '+muted}}/>}
            </span>
            <ValueLabel value={value} text={format(value,column,first+index)} visible={chart.values||value===null}/>
          </span>;
        })}</span>
      </>;
      return interact?<button type="button" className="omni-chart-ranking__row omni-chart-ranking__row--action"
        key={row.key} title={label} aria-label={'Filtrar por '+row.label} onClick={()=>actions?.filter(filters!)}>{content}</button>
        :<div className="omni-chart-ranking__row" key={row.key} title={label}>{content}</div>;
    })}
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
export function ColumnChart({rows,series,format,dark,showLegend=true,actions,presentation,wholeValues=false,hourly=false}:{
  rows:ChartRow[];series:ChartSeries[];format:ChartFormat;dark:boolean;showLegend?:boolean;actions?:ChartActions;presentation?:ChartPresentation;wholeValues?:boolean;hourly?:boolean;
}){
  const chart=normalizeChartPresentation(presentation);
  const scale=chartScale(rows.flatMap(row=>row.values),chart);
  const {page,pageCount,first,visibleRows,setPage}=useRowPage(rows,hourly?24:series.length>3?3:6);
  const [hour,setHour]=useState('');
  const chosenHour=rows.findIndex(row=>row.key===hour);
  const selectedHour=chosenHour>=0?chosenHour:Math.max(0,rows.findIndex(row=>row.values[0]!==null));
  const marks=chartTicks(scale,4,wholeValues);
  const gridTemplateColumns='repeat('+Math.max(1,visibleRows.length)+',minmax(0,1fr))';
  const labels=visibleRows.map((row,index)=>row.values.map((value,column)=>format(value,column,first+index)));
  return <div className="omni-chart-columns">
    {series.length>1&&showLegend&&<ChartLegend series={series}/>}
    {chart.target!==null&&<span className="omni-chart-target">Objetivo {axisLabel(chart.target)}</span>}
    <div className="omni-chart-columns__grid">
      <div className="omni-chart-columns__axis" aria-hidden="true">
        {marks.map(tick=><span key={tick} style={{bottom:scale.position(tick)+'%'}}>{axisLabel(tick)}</span>)}
      </div>
      <div className="omni-chart-columns__plot" role="group" aria-label="Gráfico de columnas"
        data-hourly={hourly} style={{gridTemplateColumns}}>
        {chart.grid&&marks.map(tick=><span key={tick} className="omni-chart-columns__rule" aria-hidden="true"
          style={{bottom:scale.position(tick)+'%',borderColor:tick===0?'var(--omni-rule)':border(dark)}}/>)}
        {chart.target!==null&&<span className="omni-chart-columns__rule" aria-hidden="true"
          style={{bottom:scale.position(chart.target)+'%',borderColor:neutral(dark),borderTopStyle:'dashed'}}/>}
        {visibleRows.map((row,index)=>{
          const filters=row.filters;
          const choose=hourly?()=>setHour(row.key):actions&&filters?.length?()=>actions.filter(filters):undefined;
          const label=row.label+' · '+labels[index].map((value,column)=>series.length>1?series[column].label+' '+value:value).join(' · ');
          const bars=row.values.map((value,column)=>{
            const geometry=barGeometry(value,scale);
            return <span key={column} className="omni-chart-columns__track">
              {geometry&&<span aria-hidden="true" className="omni-chart-columns__bar" style={{
                bottom:geometry.size===0?'min('+geometry.start+'%, calc(100% - 2px))':geometry.start+'%',
                height:geometry.size===0?2:geometry.size+'%',background:row.color||series[column].color}}/>}
            </span>;
          });
          return choose?<button key={row.key} type="button" className="omni-chart-columns__bars" aria-label={hourly?label:'Filtrar por '+label}
            title={label} aria-pressed={hourly?index===selectedHour:undefined} onClick={choose}>{bars}</button>
            :<div key={row.key} className="omni-chart-columns__bars" role="img" aria-label={label} title={label}>{bars}</div>;
        })}
      </div>
      <div className="omni-chart-columns__labels" data-hourly={hourly} aria-hidden="true" style={{gridTemplateColumns}}>
        {visibleRows.map((row,index)=>hourly?<span key={row.key}>{index%6===0?row.label.slice(0,2):''}</span>
          :<div key={row.key}>
            {chart.values&&<div className="omni-chart-columns__values"
              style={{gridTemplateColumns:'repeat('+series.length+',minmax(0,1fr))'}}>
              {labels[index].map((value,column)=><strong key={column} className="omni-chart-columns__value">{value}</strong>)}
            </div>}
            <span className="omni-chart-columns__category" title={row.label}>{row.label}</span>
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
    {!hourly&&<details className="omni-chart-columns__details">
      <summary>Consultar valores</summary>
      <ul>
        {visibleRows.map((row,index)=><li key={row.key}>
          {series.length>1&&<strong>{row.label}</strong>}
          {labels[index].map((value,column)=><div key={column}><span>{series.length>1?series[column].label:row.label}</span><strong>{value}</strong></div>)}
        </li>)}
      </ul>
    </details>}
  </div>;
}

export function StackedChart({rows,series,format,dark,percent,showLegend=true,actions}:{rows:ChartRow[];series:ChartSeries[];format:ChartFormat;dark:boolean;percent:boolean;showLegend?:boolean;actions?:ChartActions}){
  const {page,pageCount,first,visibleRows,setPage}=useRowPage(rows,4);
  const stacks=stackChartValues(rows.map(row=>row.values),percent);
  if(!stacks)return <HorizontalChart rows={rows} series={series} format={format} dark={dark} showLegend={showLegend} actions={actions}/>;
  const scale=chartScale(stacks.flatMap(row=>row.map(segment=>segment.end)),percent?{maximum:100}:{});
  return <div role="group" aria-label={percent?'Barras apiladas al 100 %':'Barras apiladas'} style={{display:'grid',gap:12,minWidth:0}}>
    {showLegend&&<ChartLegend series={series}/>}
    <div style={{display:'flex',justifyContent:'space-between',fontSize:11,color:neutral(dark)}}><span>0</span><span>{percent?'100 %':axisLabel(scale.max)}</span></div>
    {visibleRows.map((row,offset)=>{const index=first+offset;return <div key={row.key} style={{display:'grid',gap:5}}>
      <div style={{fontSize:12}}><CategoryLabel row={row} actions={actions}/></div>
      <div style={{position:'relative',height:22,background:dark?'#303B4B':'#EFF2F6',borderRadius:4,overflow:'hidden'}}>{stacks[index].map((segment,column)=><span key={column} title={series[column].label+': '+format(row.values[column],column,index)+(percent?' · '+(segment.end-segment.start).toFixed(1)+' %':'')} style={{position:'absolute',left:scale.position(segment.start)+'%',width:(scale.position(segment.end)-scale.position(segment.start))+'%',height:'100%',background:series[column].color,borderRight:segment.end>segment.start?'1px solid '+(dark?'#252D38':'#FFFFFF'):undefined}}/>)}</div>
      <div style={{display:'flex',gap:'4px 12px',flexWrap:'wrap',fontSize:11,color:neutral(dark)}}>{row.values.map((value,column)=><span key={column}>{series[column].label}: {format(value,column,index)}</span>)}</div>
    </div>;})}
    <ChartPager page={page} count={pageCount} first={first} shown={visibleRows.length} total={rows.length} setPage={setPage} dark={dark}/>
  </div>;
}

export function HourHeatmap({rows,series,format,dark,presentation}:{rows:ChartRow[];series:ChartSeries[];format:ChartFormat;dark:boolean;presentation?:ChartPresentation}){
  const chart=normalizeChartPresentation(presentation);
  const scale=chartScale(rows.flatMap(row=>row.values),{minimum:chart.minimum,maximum:chart.maximum});
  const color=series[0]?.color||chartColor(0,dark,chart.palette);
  return <div role="group" aria-label="Actividad por hora" style={{display:'grid',gap:8}}>
    <div className="omni-chart-heatmap__cells">
      {rows.map((row,index)=>{
        const value=row.values[0],geometry=barGeometry(value,scale);
        return <div key={row.key} title={row.label+': '+format(value,0,index)} style={{position:'relative',minHeight:34,display:'grid',placeItems:'center',alignContent:'center',gap:2,border:'1px solid '+border(dark),borderRadius:5,overflow:'hidden'}}>
          {geometry&&<span aria-hidden="true" style={{position:'absolute',inset:0,background:color,opacity:.06+.44*geometry.size/100}}/>}
          <span style={{position:'relative',fontSize:11}}>{row.label}</span><strong className="omni-chart-heatmap__value">{value===null?'Sin valor':format(value,0,index)}</strong>
        </div>;
      })}
    </div>
    <div style={{display:'flex',alignItems:'center',gap:6,fontSize:11,color:neutral(dark)}}><span>Magnitud baja</span>{[.06,.20,.34,.50].map(opacity=><span key={opacity} style={{width:15,height:12,background:color,opacity,border:'1px solid '+border(dark)}}/>)}<span>Alta</span></div>
  </div>;
}
