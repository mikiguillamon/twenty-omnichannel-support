import { t, useLocale } from 'twenty-sdk/front-component';
import { ticks } from 'd3-array';
import { ChartInspectionKeyboard, ChartInspectionTooltip, inspectionText, useChartInspection, type InspectionDetail } from './dashboard-chart-inspection.tsx';
import { chartColor } from '../lib/dashboard-theme.ts';
import { WidgetPager, useWidgetPage } from './dashboard-widget-page.tsx';
import type { DashboardFilter } from '../lib/dashboard-model.ts';
import type { ChartValue } from '../lib/dashboard-chart-scale.ts';
import { chartScale, barGeometry, stackChartValues } from '../lib/dashboard-chart-scale.ts';
import { normalizeChartPresentation, type ChartPresentation, type WidgetPagination, type WidgetVisibility } from '../lib/dashboard-advanced-config.ts';

import type { ChartActions } from '../lib/dashboard-exploration.ts';
export type ChartSeries = { label: string; color: string };
export type ChartRow = { key: string; label: string; values: ChartValue[]; filters?: DashboardFilter[]; color?: string };
export type ChartFormat = (value: ChartValue, column: number, row: number) => string;
type WidgetDisplay = { pagination?:WidgetPagination|null; visibility?:Partial<WidgetVisibility> };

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

export function AnswerList({answers,dark,pagination,visibility}:{answers:string[];dark:boolean}&WidgetDisplay){
  const {page,pageCount,first,visibleRows,setPage}=useWidgetPage(answers,5,pagination);
  return <div className="omni-chart-answers">
    <ul key={page} role="list" aria-label={t('Unique responses')} tabIndex={0}>
      {visibleRows.map((answer,index)=><li key={first+index}>{answer}</li>)}
    </ul>
    <WidgetPager page={page} pageCount={pageCount} first={first} shown={visibleRows.length} total={answers.length} setPage={setPage} dark={dark} showRange={visibility?.pagerRange}/>
  </div>;
}

function ValueLabel({value,text}:{value:ChartValue;text:string}){
  return <span style={{fontVariantNumeric:'tabular-nums',overflowWrap:'anywhere',fontWeight:600}}>
    {value===null?t('No value'):text}
  </span>;
}

export function HorizontalChart({rows,series,format,dark,showLegend=true,muted:customMuted,actions,presentation,pagination,visibility,scaleRows=rows}:{
  rows:ChartRow[];series:ChartSeries[];format:ChartFormat;dark:boolean;showLegend?:boolean;muted?:string;actions?:ChartActions;presentation?:ChartPresentation;
  scaleRows?:ChartRow[];
}&WidgetDisplay){
  const locale = useLocale();
  const chart=normalizeChartPresentation(presentation);
  const target=visibility?.target===false?null:chart.target;
  const showLabels=visibility?.categoryLabels!==false;
  const showTooltip=visibility?.tooltips!==false;
  const scale=chartScale(scaleRows.flatMap(row=>row.values),{...chart,target});
  const fallbackSize=series.length>1?3:5;
  const {page,pageCount,first,visibleRows,setPage}=useWidgetPage(rows,fallbackSize,pagination);
  const muted=customMuted||neutral(dark),line=border(dark);
  const inspection=useChartInspection<string>(showTooltip);
  const activeIndex=visibleRows.findIndex(row=>row.key===inspection.active);
  const activeRow=visibleRows[activeIndex];
  const anchorTooltip=showTooltip&&pagination!==undefined&&visibleRows.length>fallbackSize;
  const tooltip=<ChartInspectionTooltip enabled={showTooltip}
    detail={activeRow?rowDetails(activeRow,series,format,first+activeIndex):undefined}
    touchFilter={Boolean(actions&&activeRow?.filters?.length&&inspection.pinned===activeRow.key)}/>;
  return <div role="group" aria-label={t('Bar chart')} className="omni-chart-ranking">
    {series.length>1&&showLegend&&<ChartLegend series={series}/>}
    {target!==null&&<span className="omni-chart-target">{t('Target') + ' '}{axisLabel(target,locale)}</span>}
    {visibleRows.map((row,index)=>{
      const filters=row.filters;
      const filter=actions&&filters?.length?()=>actions.filter(filters):undefined;
      const label=inspectionText(rowDetails(row,series,format,first+index));
      const content=<>
        {showLabels&&<span className="omni-chart-ranking__name">{row.label}</span>}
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
              {target!==null&&<span style={{position:'absolute',left:scale.position(target)+'%',insetBlock:-3,borderLeft:'1px dashed '+muted}}/>}
            </span>
            {chart.values&&<ValueLabel value={value} text={format(value,column,first+index)}/>}
          </span>;
        })}</span>
      </>;
      return <button type="button" className="omni-chart-ranking__row" key={row.key} {...inspection.point(row.key,filter)}
        style={{gridTemplateColumns:showLabels?undefined:'minmax(0,1fr)',position:anchorTooltip?'relative':undefined}}
        aria-label={filter?(t('Filter by') + ' ')+label:label}>{content}{anchorTooltip&&activeIndex===index&&tooltip}</button>;
    })}
    {!anchorTooltip&&tooltip}
    <WidgetPager page={page} pageCount={pageCount} first={first} shown={visibleRows.length} total={rows.length} setPage={setPage} dark={dark} showRange={visibility?.pagerRange}/>
  </div>;
}
export function ChartLegend({series}:{series:ChartSeries[]}){
  return <div style={{display:'flex',flexWrap:'wrap',gap:'6px 14px',fontSize:11}}>
    {series.map((item,index)=><span key={index} style={{display:'inline-flex',alignItems:'center',gap:6,overflowWrap:'anywhere'}}>
      <span aria-hidden="true" style={{width:9,height:9,flexShrink:0,borderRadius:2,background:item.color}}/>{item.label}
    </span>)}
  </div>;
}
export function ColumnChart({rows,series,format,dark,showLegend=true,actions,presentation,wholeValues=false,hourly=false,pagination,visibility,scaleRows=rows}:{
  rows:ChartRow[];series:ChartSeries[];format:ChartFormat;dark:boolean;showLegend?:boolean;actions?:ChartActions;presentation?:ChartPresentation;wholeValues?:boolean;hourly?:boolean;
  scaleRows?:ChartRow[];
}&WidgetDisplay){
  const locale = useLocale();
  const chart=normalizeChartPresentation(presentation);
  const target=visibility?.target===false?null:chart.target;
  const showLabels=visibility?.categoryLabels!==false;
  const showAxis=visibility?.valueAxis!==false;
  const showTooltip=visibility?.tooltips!==false;
  const showValues=!hourly&&chart.values;
  const scale=chartScale(scaleRows.flatMap(row=>row.values),{...chart,target});
  const fallbackSize=hourly?24:series.length>3?3:6;
  const {page,pageCount,first,visibleRows,setPage}=useWidgetPage(rows,fallbackSize,pagination);
  const inspection=useChartInspection<string>(showTooltip);
  const activeIndex=visibleRows.findIndex(row=>row.key===inspection.active);
  const activeRow=visibleRows[activeIndex];
  const activeDetail=activeRow?rowDetails(activeRow,series,format,first+activeIndex):undefined;
  const focusedIndex=visibleRows.findIndex(row=>row.key===inspection.focused);
  const hourLabelStep=pagination?.enabled?Math.max(1,Math.ceil(visibleRows.length/4)):6;
  const marks=chartTicks(scale,4,wholeValues);
  const gridTemplateColumns='repeat('+Math.max(1,visibleRows.length)+',minmax(0,1fr))';
  const scrollColumns=!hourly&&pagination!==undefined&&visibleRows.length>fallbackSize;
  const plotMinimum=scrollColumns?visibleRows.length*Math.max(44,series.length*(showValues?31:12))+(showAxis?45:0):undefined;
  const grid=<div className="omni-chart-columns__grid"
    style={{minWidth:plotMinimum,gridTemplateColumns:showAxis?undefined:'0 minmax(0,1fr)',columnGap:showAxis?undefined:0}}>
      {showAxis&&<div className="omni-chart-columns__axis" aria-hidden="true">
        {marks.map(tick=><span key={tick} style={{bottom:scale.position(tick)+'%'}}>{axisLabel(tick,locale)}</span>)}
      </div>}
      <div className="omni-chart-columns__plot" role={hourly?'application':'group'} aria-label={hourly?t('Hours of the day'):t('Column chart')}
        {...(hourly?inspection.keyboard(visibleRows.map(row=>row.key)):{})}
        data-hourly={hourly} style={{gridTemplateColumns}}>
        {chart.grid&&marks.map(tick=><span key={tick} className="omni-chart-columns__rule" aria-hidden="true"
          style={{bottom:scale.position(tick)+'%',borderColor:tick===0?'var(--omni-rule)':border(dark)}}/>)}
        {target!==null&&<span className="omni-chart-columns__rule" aria-hidden="true"
          style={{bottom:scale.position(target)+'%',borderColor:neutral(dark),borderTopStyle:'dashed'}}/>}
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
        {!scrollColumns&&<ChartInspectionTooltip enabled={showTooltip} detail={activeDetail} x={100*(activeIndex+.5)/Math.max(1,visibleRows.length)}
          touchFilter={Boolean(!hourly&&actions&&activeRow?.filters?.length&&inspection.pinned===activeRow.key)}/>}
        {hourly&&<ChartInspectionKeyboard hintId={inspection.hintId}
          detail={focusedIndex<0?undefined:rowDetails(visibleRows[focusedIndex],series,format,first+focusedIndex)}/>}
      </div>
      {(showLabels||showValues)&&<div className="omni-chart-columns__labels" data-hourly={hourly} aria-hidden="true" style={{gridTemplateColumns}}>
        {visibleRows.map((row,index)=>hourly?<span key={row.key}>{index%hourLabelStep===0?row.label.slice(0,2):''}</span>
          :<div key={row.key}>
            {showValues&&<div className="omni-chart-columns__values"
              style={{gridTemplateColumns:'repeat('+series.length+',minmax(0,1fr))'}}>
              {row.values.map((value,column)=><strong key={column} className="omni-chart-columns__value">{format(value,column,first+index)}</strong>)}
            </div>}
            {showLabels&&<span className="omni-chart-columns__category">{row.label}</span>}
          </div>)}
      </div>}
    </div>;
  return <div className="omni-chart-columns">
    {series.length>1&&showLegend&&<ChartLegend series={series}/>}
    {target!==null&&<span className="omni-chart-target">{t('Target') + ' '}{axisLabel(target,locale)}</span>}
    {scrollColumns?<div className="omni-chart-columns__viewport" style={{position:'relative',display:'flex',flexDirection:'column',flex:'1 0 auto',minWidth:0}}>
      <div key={visibleRows[0]?.key} style={{display:'flex',flexDirection:'column',flex:'1 0 auto',overflowX:'auto',overscrollBehaviorX:'contain',scrollbarWidth:'thin'}}>{grid}</div>
      <ChartInspectionTooltip enabled={showTooltip} detail={activeDetail}
        touchFilter={Boolean(actions&&activeRow?.filters?.length&&inspection.pinned===activeRow.key)}/>
    </div>:grid}
    <WidgetPager page={page} pageCount={pageCount} first={first} shown={visibleRows.length} total={rows.length} setPage={setPage} dark={dark} showRange={visibility?.pagerRange}/>
  </div>;
}

export function StackedChart({rows,series,format,dark,percent,showLegend=true,actions,presentation,pagination,visibility,scaleRows=rows}:{
  rows:ChartRow[];series:ChartSeries[];format:ChartFormat;dark:boolean;percent:boolean;showLegend?:boolean;actions?:ChartActions;presentation?:ChartPresentation;
  scaleRows?:ChartRow[];
}&WidgetDisplay){
  const locale = useLocale();
  const chart=normalizeChartPresentation(presentation);
  const target=visibility?.target===false||percent?null:chart.target;
  const showTooltip=visibility?.tooltips!==false;
  const fallbackSize=4;
  const {page,pageCount,first,visibleRows,setPage}=useWidgetPage(rows,fallbackSize,pagination);
  const inspection=useChartInspection<string>(showTooltip);
  const stacks=stackChartValues(rows.map(row=>row.values),percent);
  const scaleStacks=scaleRows===rows?stacks:stackChartValues(scaleRows.map(row=>row.values),percent);
  if(!stacks||!scaleStacks)return <HorizontalChart rows={rows} series={series} format={format} dark={dark}
    showLegend={showLegend} actions={actions} presentation={presentation} pagination={pagination} visibility={visibility} scaleRows={scaleRows}/>;
  const scale=chartScale(scaleStacks.flatMap(row=>row.map(segment=>segment.end)),percent?{maximum:100}:{...chart,target});
  const details=visibleRows.map((row,offset)=>rowDetails(row,series,(value,column,index)=>{
    const text=format(value,column,index);
    const {start,end}=stacks[index][column];
    return percent&&visibility?.percentages!==false?text+' · '+axisLabel(end-start,locale)+' %':text;
  },first+offset));
  const activeIndex=visibleRows.findIndex(row=>row.key===inspection.active);
  const activeRow=visibleRows[activeIndex];
  const anchorTooltip=showTooltip&&pagination!==undefined&&visibleRows.length>fallbackSize;
  const tooltip=<ChartInspectionTooltip enabled={showTooltip} detail={details[activeIndex]}
    touchFilter={Boolean(actions&&activeRow?.filters?.length&&inspection.pinned===activeRow.key)}/>;
  return <div role="group" aria-label={percent?t('100% stacked bars'):t('Stacked bars')} className="omni-chart-stacked">
    {showLegend&&<ChartLegend series={series}/>}
    {target!==null&&<span className="omni-chart-target">{t('Target') + ' '}{axisLabel(target,locale)}</span>}
    {visibility?.valueAxis!==false&&<div style={{display:'flex',justifyContent:'space-between',fontSize:11,color:neutral(dark)}}>
      <span>{axisLabel(scale.min,locale)}</span><span>{percent?'100 %':axisLabel(scale.max,locale)}</span>
    </div>}
    {visibleRows.map((row,offset)=>{
      const index=first+offset,filters=row.filters;
      const filter=actions&&filters?.length?()=>actions.filter(filters):undefined;
      const label=inspectionText(details[offset]);
      return <button key={row.key} type="button" className="omni-chart-stacked__row"
        {...inspection.point(row.key,filter)} aria-label={filter?(t('Filter by') + ' ')+label:label}
        style={anchorTooltip?{position:'relative'}:undefined}>
        {visibility?.categoryLabels!==false&&<span>{row.label}</span>}
        <span aria-hidden="true" style={{position:'relative',height:22,background:chart.grid?(dark?'#303B4B':'#EFF2F6'):undefined,borderRadius:4,overflow:'hidden'}}>
          {stacks[index].map((segment,column)=><span key={column} style={{position:'absolute',left:scale.position(segment.start)+'%',width:(scale.position(segment.end)-scale.position(segment.start))+'%',height:'100%',background:series[column].color,borderRight:segment.end>segment.start?'1px solid '+(dark?'#252D38':'#FFFFFF'):undefined}}/>)}
          {target!==null&&<span style={{position:'absolute',left:'min('+scale.position(target)+'%, calc(100% - 1px))',insetBlock:0,borderLeft:'1px dashed '+neutral(dark)}}/>}
        </span>
        {chart.values&&<span style={{display:'flex',gap:'4px 12px',flexWrap:'wrap',fontSize:11,color:neutral(dark)}}>{row.values.map((value,column)=><span key={column}>{series[column].label}: {format(value,column,index)}</span>)}</span>}
        {anchorTooltip&&activeIndex===offset&&tooltip}
      </button>;
    })}
    {!anchorTooltip&&tooltip}
    <WidgetPager page={page} pageCount={pageCount} first={first} shown={visibleRows.length} total={rows.length} setPage={setPage} dark={dark} showRange={visibility?.pagerRange}/>
  </div>;
}

export function HourHeatmap({rows,series,format,dark,presentation,showLegend=true,pagination,visibility}:{
  rows:ChartRow[];series:ChartSeries[];format:ChartFormat;dark:boolean;presentation?:ChartPresentation;showLegend?:boolean;
}&WidgetDisplay){
  const chart=normalizeChartPresentation(presentation);
  const scale=chartScale(rows.flatMap(row=>row.values),{minimum:chart.minimum,maximum:chart.maximum});
  const color=series[0]?.color||chartColor(0,dark,chart.palette,chart.customColors);
  const showTooltip=visibility?.tooltips!==false;
  const inspection=useChartInspection<string>(showTooltip);
  const {page,pageCount,first,visibleRows,setPage}=useWidgetPage(rows,null,pagination);
  const details=visibleRows.map((row,index)=>rowDetails(row,series,format,first+index));
  const activeIndex=visibleRows.findIndex(row=>row.key===inspection.active);
  const focusedIndex=visibleRows.findIndex(row=>row.key===inspection.focused);
  return <div role="group" aria-label={t('Hourly activity')} style={{display:'grid',gap:8}}>
    <div className="omni-chart-heatmap__cells" role="application" aria-label={t('Heatmap hours')}
      {...inspection.keyboard(visibleRows.map(row=>row.key))}>
      {visibleRows.map((row,index)=>{
        const value=row.values[0],geometry=barGeometry(value,scale);
        return <div key={row.key} role="img" aria-label={inspectionText(details[index])} {...inspection.point(row.key)}
          className="omni-chart-heatmap__cell" style={{borderColor:chart.grid?border(dark):'transparent'}}>
          {geometry&&<span aria-hidden="true" style={{position:'absolute',inset:0,background:color,opacity:.06+.44*geometry.size/100}}/>}
          {visibility?.categoryLabels!==false&&<span style={{position:'relative',fontSize:11}}>{row.label}</span>}
          {chart.values&&<strong className="omni-chart-heatmap__value">{value===null?t('No value'):format(value,0,first+index)}</strong>}
        </div>;
      })}
      <ChartInspectionTooltip enabled={showTooltip} detail={details[activeIndex]}/>
      <ChartInspectionKeyboard hintId={inspection.hintId} detail={details[focusedIndex]}/>
    </div>
    {showLegend&&<div style={{display:'flex',alignItems:'center',gap:6,fontSize:11,color:neutral(dark)}}><span>{t('Low magnitude')}</span>{[.06,.20,.34,.50].map(opacity=><span key={opacity} style={{width:15,height:12,background:color,opacity,border:'1px solid '+border(dark)}}/>)}<span>{t('High')}</span></div>}
    <WidgetPager page={page} pageCount={pageCount} first={first} shown={visibleRows.length} total={rows.length} setPage={setPage} dark={dark} showRange={visibility?.pagerRange}/>
  </div>;
}
