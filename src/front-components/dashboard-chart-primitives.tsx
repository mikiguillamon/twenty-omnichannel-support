import { t, useLocale } from 'twenty-sdk/front-component';
import { useState } from 'react';
import { ticks } from 'd3-array';
import type { CSSProperties } from 'react';
import { ChartInspectionKeyboard, ChartInspectionTooltip, inspectionText, useChartInspection, type InspectionDetail } from './dashboard-chart-inspection.tsx';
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
export const axisLabel = (value:number, locale:string) => new Intl.NumberFormat(locale,{notation:'compact',maximumFractionDigits:3}).format(value);
export function chartTicks(scale: ReturnType<typeof chartScale>, count: number, wholeValues = false): number[] {
  const density=wholeValues?Math.min(count,Math.max(1,Math.floor(scale.max-scale.min))):count;
  const values = ticks(scale.min, scale.max, density);
  return values.length >= 2 ? values : [scale.min, scale.max];
}
const neutral = (dark:boolean) => dark ? '#AEBAD1' : '#59687D';
const border = (dark:boolean) => dark ? '#46536A' : '#DCE3ED';

function rowDetails(row:ChartRow,series:ChartSeries[],format:ChartFormat,index:number):InspectionDetail{
  return {label:row.label,values:row.values.map((value,column)=>({
    value:value===null?t('No value'):format(value,column,index),
    label:series.length>1?series[column].label:undefined,
    color:row.color||series[column].color,
  }))};
}

const hiddenText:CSSProperties={position:'absolute',height:1,width:1,overflow:'hidden',clipPath:'inset(50%)',whiteSpace:'nowrap'};
const buttonStyle:CSSProperties={font:'inherit',color:'inherit',background:'transparent',border:'1px solid currentColor',
  borderRadius:5,minHeight:26,padding:'2px 8px',cursor:'pointer'};
const rankPageSize=5;

function useRowPage<T>(rows:T[],pageSize:number){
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
      <span aria-live="polite">{t('{start}–{end} of {total}', { start: first + 1, end: first + shown, total })}</span>
      <span style={{display:'flex',gap:6}}>
        <button type="button" style={buttonStyle} disabled={page===0} onClick={()=>setPage(page-1)}>{t('Previous')}</button>
        <button type="button" style={buttonStyle} disabled={page+1===count} onClick={()=>setPage(page+1)}>{t('Next')}</button>
      </span>
    </div>;
}

export function AnswerList({answers,dark}:{answers:string[];dark:boolean}){
  const {page,pageCount,first,visibleRows,setPage}=useRowPage(answers,5);
  return <div className="omni-chart-answers">
    <ul key={page} role="list" aria-label={t('Unique responses')} tabIndex={0}>
      {visibleRows.map((answer,index)=><li key={first+index}>{answer}</li>)}
    </ul>
    <ChartPager page={page} count={pageCount} first={first} shown={visibleRows.length} total={answers.length} setPage={setPage} dark={dark}/>
  </div>;
}

function ValueLabel({value,text,visible=true}:{value:ChartValue;text:string;visible?:boolean}){
  return <span style={visible?{fontVariantNumeric:'tabular-nums',overflowWrap:'anywhere',fontWeight:600}:hiddenText}>
    {value===null?t('No value'):text}
  </span>;
}

export function HorizontalChart({rows,series,format,dark,showLegend=true,muted:customMuted,actions,presentation}:{
  rows:ChartRow[];series:ChartSeries[];format:ChartFormat;dark:boolean;showLegend?:boolean;muted?:string;actions?:ChartActions;presentation?:ChartPresentation;
}){
  const locale = useLocale();
  const chart=normalizeChartPresentation(presentation);
  const scale=chartScale(rows.flatMap(row=>row.values),chart);
  const {page,pageCount,first,visibleRows,setPage}=useRowPage(rows,series.length>1?3:rankPageSize);
  const muted=customMuted||neutral(dark),line=border(dark);
  const inspection=useChartInspection<string>();
  const activeIndex=visibleRows.findIndex(row=>row.key===inspection.active);
  const activeRow=visibleRows[activeIndex];
  return <div role="group" aria-label={t('Bar chart')} className="omni-chart-ranking">
    {series.length>1&&showLegend&&<ChartLegend series={series}/>}
    {chart.target!==null&&<span className="omni-chart-target">{t('Target') + ' '}{axisLabel(chart.target,locale)}</span>}
    {visibleRows.map((row,index)=>{
      const filters=row.filters;
      const filter=actions&&filters?.length?()=>actions.filter(filters):undefined;
      const label=inspectionText(rowDetails(row,series,format,first+index));
      const content=<>
        <span className="omni-chart-ranking__name">{row.label}</span>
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
      return <button type="button" className="omni-chart-ranking__row" key={row.key} {...inspection.point(row.key,filter)}
        aria-label={filter?(t('Filter by') + ' ')+label:label}>{content}</button>;
    })}
    <ChartInspectionTooltip detail={activeRow?rowDetails(activeRow,series,format,first+activeIndex):undefined}
      touchFilter={Boolean(actions&&activeRow?.filters?.length&&inspection.pinned===activeRow.key)}/>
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
  const locale = useLocale();
  const chart=normalizeChartPresentation(presentation);
  const scale=chartScale(rows.flatMap(row=>row.values),chart);
  const {page,pageCount,first,visibleRows,setPage}=useRowPage(rows,hourly?24:series.length>3?3:6);
  const inspection=useChartInspection<string>();
  const activeIndex=visibleRows.findIndex(row=>row.key===inspection.active);
  const activeRow=visibleRows[activeIndex];
  const activeDetail=activeRow?rowDetails(activeRow,series,format,first+activeIndex):undefined;
  const focusedIndex=visibleRows.findIndex(row=>row.key===inspection.focused);
  const marks=chartTicks(scale,4,wholeValues);
  const gridTemplateColumns='repeat('+Math.max(1,visibleRows.length)+',minmax(0,1fr))';
  const labels=visibleRows.map((row,index)=>row.values.map((value,column)=>format(value,column,first+index)));
  return <div className="omni-chart-columns">
    {series.length>1&&showLegend&&<ChartLegend series={series}/>}
    {chart.target!==null&&<span className="omni-chart-target">{t('Target') + ' '}{axisLabel(chart.target,locale)}</span>}
    <div className="omni-chart-columns__grid">
      <div className="omni-chart-columns__axis" aria-hidden="true">
        {marks.map(tick=><span key={tick} style={{bottom:scale.position(tick)+'%'}}>{axisLabel(tick,locale)}</span>)}
      </div>
      <div className="omni-chart-columns__plot" role={hourly?'application':'group'} aria-label={hourly?t('Hours of the day'):t('Column chart')}
        {...(hourly?inspection.keyboard(visibleRows.map(row=>row.key)):{})}
        data-hourly={hourly} style={{gridTemplateColumns}}>
        {chart.grid&&marks.map(tick=><span key={tick} className="omni-chart-columns__rule" aria-hidden="true"
          style={{bottom:scale.position(tick)+'%',borderColor:tick===0?'var(--omni-rule)':border(dark)}}/>)}
        {chart.target!==null&&<span className="omni-chart-columns__rule" aria-hidden="true"
          style={{bottom:scale.position(chart.target)+'%',borderColor:neutral(dark),borderTopStyle:'dashed'}}/>}
        {visibleRows.map((row,index)=>{
          const filters=row.filters;
          const filter=!hourly&&actions&&filters?.length?()=>actions.filter(filters):undefined;
          const label=inspectionText(rowDetails(row,series,format,first+index));
          const bars=row.values.map((value,column)=>{
            const geometry=barGeometry(value,scale);
            return <span key={column} className="omni-chart-columns__track">
              {geometry&&<span aria-hidden="true" className="omni-chart-columns__bar" style={{
                bottom:geometry.size===0?'min('+geometry.start+'%, calc(100% - 2px))':geometry.start+'%',
                height:geometry.size===0?2:geometry.size+'%',background:row.color||series[column].color}}/>}
            </span>;
          });
          return hourly?<div key={row.key} className="omni-chart-columns__bars" {...inspection.point(row.key)} role="img" aria-label={label}>{bars}</div>
            :<button key={row.key} type="button" className="omni-chart-columns__bars" {...inspection.point(row.key,filter)}
              aria-label={filter?(t('Filter by') + ' ')+label:label}>{bars}</button>;
        })}
        <ChartInspectionTooltip detail={activeDetail} x={100*(activeIndex+.5)/Math.max(1,visibleRows.length)}
          touchFilter={Boolean(!hourly&&actions&&activeRow?.filters?.length&&inspection.pinned===activeRow.key)}/>
        {hourly&&<ChartInspectionKeyboard hintId={inspection.hintId}
          detail={focusedIndex<0?undefined:rowDetails(visibleRows[focusedIndex],series,format,focusedIndex)}/>}
      </div>
      <div className="omni-chart-columns__labels" data-hourly={hourly} aria-hidden="true" style={{gridTemplateColumns}}>
        {visibleRows.map((row,index)=>hourly?<span key={row.key}>{index%6===0?row.label.slice(0,2):''}</span>
          :<div key={row.key}>
            {chart.values&&<div className="omni-chart-columns__values"
              style={{gridTemplateColumns:'repeat('+series.length+',minmax(0,1fr))'}}>
              {labels[index].map((value,column)=><strong key={column} className="omni-chart-columns__value">{value}</strong>)}
            </div>}
            <span className="omni-chart-columns__category">{row.label}</span>
          </div>)}
      </div>
    </div>
    <ChartPager page={page} count={pageCount} first={first} shown={visibleRows.length} total={rows.length} setPage={setPage} dark={dark}/>
  </div>;
}

export function StackedChart({rows,series,format,dark,percent,showLegend=true,actions}:{rows:ChartRow[];series:ChartSeries[];format:ChartFormat;dark:boolean;percent:boolean;showLegend?:boolean;actions?:ChartActions}){
  const locale = useLocale();
  const {page,pageCount,first,visibleRows,setPage}=useRowPage(rows,4);
  const inspection=useChartInspection<string>();
  const stacks=stackChartValues(rows.map(row=>row.values),percent);
  if(!stacks)return <HorizontalChart rows={rows} series={series} format={format} dark={dark} showLegend={showLegend} actions={actions}/>;
  const scale=chartScale(stacks.flatMap(row=>row.map(segment=>segment.end)),percent?{maximum:100}:{});
  const details=visibleRows.map((row,offset)=>rowDetails(row,series,(value,column,index)=>{
    const text=format(value,column,index);
    const {start,end}=stacks[index][column];
    return percent?text+' · '+axisLabel(end-start,locale)+' %':text;
  },first+offset));
  const activeIndex=visibleRows.findIndex(row=>row.key===inspection.active);
  const activeRow=visibleRows[activeIndex];
  return <div role="group" aria-label={percent?t('100% stacked bars'):t('Stacked bars')} className="omni-chart-stacked">
    {showLegend&&<ChartLegend series={series}/>}
    <div style={{display:'flex',justifyContent:'space-between',fontSize:11,color:neutral(dark)}}><span>0</span><span>{percent?'100 %':axisLabel(scale.max,locale)}</span></div>
    {visibleRows.map((row,offset)=>{
      const index=first+offset,filters=row.filters;
      const filter=actions&&filters?.length?()=>actions.filter(filters):undefined;
      const label=inspectionText(details[offset]);
      return <button key={row.key} type="button" className="omni-chart-stacked__row"
        {...inspection.point(row.key,filter)} aria-label={filter?(t('Filter by') + ' ')+label:label}>
        <span>{row.label}</span>
        <span style={{position:'relative',height:22,background:dark?'#303B4B':'#EFF2F6',borderRadius:4,overflow:'hidden'}}>{stacks[index].map((segment,column)=><span key={column} aria-hidden="true" style={{position:'absolute',left:scale.position(segment.start)+'%',width:(scale.position(segment.end)-scale.position(segment.start))+'%',height:'100%',background:series[column].color,borderRight:segment.end>segment.start?'1px solid '+(dark?'#252D38':'#FFFFFF'):undefined}}/>)}</span>
        <span style={{display:'flex',gap:'4px 12px',flexWrap:'wrap',fontSize:11,color:neutral(dark)}}>{row.values.map((value,column)=><span key={column}>{series[column].label}: {format(value,column,index)}</span>)}</span>
      </button>;
    })}
    <ChartInspectionTooltip detail={details[activeIndex]}
      touchFilter={Boolean(actions&&activeRow?.filters?.length&&inspection.pinned===activeRow.key)}/>
    <ChartPager page={page} count={pageCount} first={first} shown={visibleRows.length} total={rows.length} setPage={setPage} dark={dark}/>
  </div>;
}

export function HourHeatmap({rows,series,format,dark,presentation}:{rows:ChartRow[];series:ChartSeries[];format:ChartFormat;dark:boolean;presentation?:ChartPresentation}){
  const chart=normalizeChartPresentation(presentation);
  const scale=chartScale(rows.flatMap(row=>row.values),{minimum:chart.minimum,maximum:chart.maximum});
  const color=series[0]?.color||chartColor(0,dark,chart.palette);
  const inspection=useChartInspection<string>();
  const details=rows.map((row,index)=>rowDetails(row,series,format,index));
  const activeIndex=rows.findIndex(row=>row.key===inspection.active);
  const focusedIndex=rows.findIndex(row=>row.key===inspection.focused);
  return <div role="group" aria-label={t('Hourly activity')} style={{display:'grid',gap:8}}>
    <div className="omni-chart-heatmap__cells" role="application" aria-label={t('Heatmap hours')}
      {...inspection.keyboard(rows.map(row=>row.key))}>
      {rows.map((row,index)=>{
        const value=row.values[0],geometry=barGeometry(value,scale);
        return <div key={row.key} role="img" aria-label={inspectionText(details[index])} {...inspection.point(row.key)}
          className="omni-chart-heatmap__cell" style={{borderColor:border(dark)}}>
          {geometry&&<span aria-hidden="true" style={{position:'absolute',inset:0,background:color,opacity:.06+.44*geometry.size/100}}/>}
          <span style={{position:'relative',fontSize:11}}>{row.label}</span><strong className="omni-chart-heatmap__value">{value===null?t('No value'):format(value,0,index)}</strong>
        </div>;
      })}
      <ChartInspectionTooltip detail={details[activeIndex]}/>
      <ChartInspectionKeyboard hintId={inspection.hintId} detail={details[focusedIndex]}/>
    </div>
    <div style={{display:'flex',alignItems:'center',gap:6,fontSize:11,color:neutral(dark)}}><span>{t('Low magnitude')}</span>{[.06,.20,.34,.50].map(opacity=><span key={opacity} style={{width:15,height:12,background:color,opacity,border:'1px solid '+border(dark)}}/>)}<span>{t('High')}</span></div>
  </div>;
}
