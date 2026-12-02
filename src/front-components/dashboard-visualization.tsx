import { memo, useMemo, useState } from 'react';
import { categoryFilter, type ChartActions } from '../lib/dashboard-exploration.ts';
import { chartScale, chartSegments, donutSegments } from '../lib/dashboard-chart-scale.ts';
import { CategoryLabel, ColumnChart, HorizontalChart, HourHeatmap, PointDetails, chartColor, type ChartRow } from './dashboard-chart-primitives.tsx';
import { AdvancedVisualization, ResolvedAdvancedVisualization, formattedValue } from './dashboard-advanced-visualization.tsx';
import { normalizeAppearance, normalizeChartPresentation, safeDashboardUrl, type ChartPresentation } from '../lib/dashboard-advanced-config.ts';
import { summarize, formatMetric, metricDelta, type Dataset, type Point, type Summary } from '../lib/dashboard-analytics.ts';
import type { NativeDashboardResult } from '../lib/dashboard-native-analytics.ts';
import { type DashboardWidget, type Period } from '../lib/dashboard-model.ts';

// The Twenty 2.50 Front Component renderer runs in a Remote DOM worker.
// Keep charts dependency-free, semantic, and restricted to supported SVG/CSS.


const compact = (value:number) => new Intl.NumberFormat('es-ES',{notation:'compact',maximumFractionDigits:1}).format(value);
type Props = {
  widget: DashboardWidget;
  period: Period;
  data?: Dataset;
  native?: NativeDashboardResult;
  actions?: ChartActions;
  sourceError?: string;
  dark: boolean;
};

function Empty({label, dark}:{label:string;dark:boolean}) {
  return <div role="status" style={{minHeight:150,display:'flex',justifyContent:'center',alignItems:'center',
    textAlign:'center',padding:18,fontSize:12,color:dark?'#AEBAD1':'#67758A',
    background:dark?'#293440':'#F7F9FC',borderRadius:8}}>{label}</div>;
}
// Twenty 2.50 drops SVG pathLength. Define the actual arc in viewBox units.
function donutArcPath(start:number,size:number):string{
  const point=(percent:number)=>{
    const angle=(percent/100)*2*Math.PI-Math.PI/2;
    return Number((80+61*Math.cos(angle)).toFixed(4))+' '+Number((80+61*Math.sin(angle)).toFixed(4));
  };
  const origin=point(start);
  if(size>=100)return 'M'+origin+' A61 61 0 0 1 '+point(start+50)+' A61 61 0 0 1 '+origin;
  return 'M'+origin+' A61 61 0 '+(size>50?1:0)+' 1 '+point(start+size);
}
function Donut({rows,dark,recordCount,accent,showLegend,format,actions,presentation}:{
  rows:ChartRow[];dark:boolean;recordCount:number|null;accent?:string;showLegend:boolean;
  format:(value:number|null)=>string;actions?:ChartActions;presentation:ChartPresentation;
}){
  const ranked=rows.filter(row=>row.values[0]!==null&&row.values[0]!>0)
    .sort((left,right)=>right.values[0]!-left.values[0]!);
  const primary=ranked.slice(0,5);
  const remainder=ranked.slice(5);
  const total=ranked.reduce((sum,row)=>sum+row.values[0]!,0);
  const parts=remainder.length?[...primary,{key:'others',label:'Otros',values:[remainder.reduce((sum,row)=>sum+row.values[0]!,0)]}]:primary;
  const segments=donutSegments(parts.map(row=>row.values[0]!));
  const color=(index:number)=>index===0&&accent?accent:chartColor(index,dark,presentation.palette);
  const rest=rows.filter(row=>!primary.includes(row));
  if(!segments)return <HorizontalChart rows={rows} series={[{label:'Valor',color:color(0)}]} format={format} dark={dark} actions={actions} presentation={presentation}/>;
  return <div style={{display:'grid',gap:12,minWidth:0}}>
    <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',justifyContent:'center',gap:'12px 18px'}}>
      <div style={{position:'relative',width:'min(100%,144px)',minWidth:0,flex:'0 1 144px'}}>
        <svg viewBox="0 0 160 160" role="img" aria-label={'Distribución: '+parts.map(row=>row.label+' '+format(row.values[0])).join(', ')}
          style={{width:'100%',height:'auto',display:'block'}}>
          <circle cx="80" cy="80" r="61" fill="none" stroke={dark?'#303B4B':'#EFF2F6'} strokeWidth="17"/>
          {segments.map((segment,index)=><path key={index} d={donutArcPath(segment.start,segment.size)} fill="none" stroke={color(index)} strokeWidth="17">
            <title>{parts[index].label+' · '+format(parts[index].values[0])}</title>
          </path>)}
        </svg>
        <div style={{position:'absolute',inset:0,display:'grid',alignContent:'center',justifyItems:'center',gap:2,pointerEvents:'none'}}>
          <strong style={{fontSize:24,lineHeight:1.1,fontWeight:650,fontVariantNumeric:'tabular-nums'}}>{compact(recordCount??total)}</strong>
          <span style={{fontSize:11,color:dark?'#AEBAD1':'#59687D'}}>{recordCount===null?'Suma':'Registros'}</span>
        </div>
      </div>
      {showLegend&&<div style={{display:'grid',gap:6,flex:'1 1 142px',minWidth:0}}>
        {parts.map((row,index)=><div key={index} style={{display:'grid',gridTemplateColumns:'7px minmax(0,1fr) auto',alignItems:'baseline',gap:7,fontSize:12}}>
          <span aria-hidden="true" style={{width:7,height:7,borderRadius:2,alignSelf:'center',background:color(index)}}/>
          <CategoryLabel row={row} actions={actions}/>
          <span style={{fontVariantNumeric:'tabular-nums',textAlign:'end'}}>
            <strong>{format(row.values[0])}</strong> · {compact(100*(row.values[0]!/total))} %
          </span>
        </div>)}
      </div>}
    </div>
    {!!rest.length&&<details style={{fontSize:12}}>
      <summary style={{cursor:'pointer',paddingBlock:4}}>Otras categorías ({rest.length})</summary>
      <HorizontalChart rows={rest} series={[{label:'Valor',color:color(1)}]} format={format} dark={dark} actions={actions} presentation={presentation}/>
    </details>}
  </div>;
}

function Timeline({points,kind,dark,title,accent,format,presentation}:{
  points:Point[];kind:'line'|'area';dark:boolean;title:string;accent?:string;format:(value:number|null)=>string;presentation:ChartPresentation;
}){
  const [picked,setPicked]=useState<number|null>(null);
  const segments=chartSegments(points);
  if(!segments.length)return <Empty label="Sin valores para este período" dark={dark}/>;
  const selected=Math.min(picked??points.length-1,points.length-1);
  const current=points[selected];
  const scale=chartScale(points.map(point=>point.value),presentation);
  const x=(index:number)=>points.length===1?150:2+index/(points.length-1)*296;
  const y=(value:number)=>4+(100-scale.position(value))*0.92;
  const stroke=accent||chartColor(0,dark,presentation.palette);
  const muted=dark?'#AEBAD1':'#59687D',grid=dark?'#475164':'#DCE3ED';
  const ticks=[scale.max,scale.min*0.5+scale.max*0.5,scale.min];
  const markers=segments.filter(segment=>segment.length===1).map(segment=>segment[0]);
  if(current.value!==null&&!markers.some(point=>point.index===selected))markers.push({index:selected,value:current.value});
  return <div style={{display:'grid',gap:8,minWidth:0}}>
    <div style={{display:'grid',gridTemplateColumns:'auto minmax(0,1fr)',columnGap:7}}>
      <div aria-hidden="true" style={{display:'flex',flexDirection:'column',justifyContent:'space-between',textAlign:'end',fontSize:11,color:muted}}>
        {ticks.map((value,index)=><span key={index}>{compact(value)}</span>)}
      </div>
      <div style={{position:'relative',minWidth:0}}>
      <svg viewBox="0 0 300 100" preserveAspectRatio="none" role="img" aria-label={title+' · evolución temporal'}
        style={{display:'block',width:'100%',height:'clamp(115px,14vw,175px)',overflow:'visible'}}>
        {presentation.grid&&ticks.map((v,index)=><line key={index} x1={0} x2={300} y1={y(v)} y2={y(v)} stroke={grid} style={{vectorEffect:'non-scaling-stroke'}}/>)}
        {scale.min<0&&scale.max>0&&<line x1={0} x2={300} y1={y(0)} y2={y(0)} stroke={muted} style={{vectorEffect:'non-scaling-stroke'}}/>}
        {presentation.target!==null&&<line x1={0} x2={300} y1={y(presentation.target)} y2={y(presentation.target)} stroke={muted} strokeDasharray="4 4" style={{vectorEffect:'non-scaling-stroke'}}/>}
        {segments.map((segment,index)=>{
          const path=segment.map((point,i)=>(i?'L':'M')+x(point.index).toFixed(2)+' '+y(point.value).toFixed(2)).join(' ');
          const first=segment[0],last=segment[segment.length-1];
          return <g key={index}>
            {kind==='area'&&segment.length>1&&<path d={path+' L '+x(last.index)+' '+y(0)+' L '+x(first.index)+' '+y(0)+' Z'} fill={stroke} opacity={0.14}/>}
            <path d={path} fill="none" stroke={stroke} strokeWidth="2.4" style={{vectorEffect:'non-scaling-stroke'}} strokeLinejoin="round" strokeLinecap="round"/>
          </g>;
        })}
      </svg>
      {markers.map(point=><span key={point.index} aria-hidden="true" style={{position:'absolute',left:(x(point.index)/3)+'%',top:y(point.value)+'%',
        width:5,height:5,transform:'translate(-50%,-50%)',borderRadius:'50%',background:stroke,pointerEvents:'none'}}/>)}
      </div>
      <div aria-hidden="true" style={{gridColumn:2,display:'flex',justifyContent:'space-between',gap:8,fontSize:11,color:muted,overflowWrap:'anywhere'}}>
        <span>{points[0].name}</span>{points.length>1&&<span>{points[points.length-1].name}</span>}
      </div>
    </div>
    {presentation.target!==null&&<span style={{fontSize:12,color:muted}}>Objetivo {format(presentation.target)}</span>}
    <PointDetails label={current.name} value={current.value===null?'Sin valor':format(current.value)} dark={dark}>
      {points.length>1&&<input type="range" min={0} max={points.length-1} step={1} value={selected}
        aria-label="Consultar valor por fecha" aria-valuetext={current.name+' · '+(current.value===null?'Sin valor':format(current.value))}
        onChange={event=>setPicked(Number(event.target.value))} style={{width:'100%',height:18,margin:0,accentColor:stroke,cursor:'pointer'}}/>}
    </PointDetails>
  </div>;
}

// Moving or resizing a tile changes its wrapper. These are the widget inputs
// used by the chart and its aggregations; CSS handles the available plot width.
const chartInputs:readonly (keyof DashboardWidget)[]=[
  'id','kind','title','source','aggregation','valueField','groupBy','dateField','filters','ratioField','ratioValue',
  'compare','periodOverride','text','url','query','appearance',
];
function sameChartProps(previous:Props,next:Props):boolean{
  return previous.native===next.native&&previous.data===next.data&&previous.dark===next.dark&&previous.sourceError===next.sourceError
    &&previous.actions?.filter===next.actions?.filter
    &&previous.period.key===next.period.key&&previous.period.start===next.period.start&&previous.period.end===next.period.end
    &&(previous.widget===next.widget||chartInputs.every(key=>previous.widget[key]===next.widget[key]));
}
export const DashboardVisualization=memo(function DashboardVisualization({widget,period,data,native,sourceError,dark,actions}:Props) {
  const appearance=normalizeAppearance(widget.appearance);
  const muted=appearance.foreground||(dark?'#AEBAD1':'#66758A');
  const url=safeDashboardUrl(widget.url);
  if(widget.kind==='text')return <p style={{fontSize:13,lineHeight:1.7,color:muted,textAlign:appearance.alignment,whiteSpace:'pre-wrap',margin:0}}>{widget.text||'Añade contenido a este bloque.'}</p>;
  if(widget.kind==='shortcut')return url
    ?<a href={url} target="_blank" rel="noopener noreferrer" style={{fontSize:13,fontWeight:600,color:appearance.accent||chartColor(0,dark),textDecoration:'underline',textUnderlineOffset:3}}>
      {appearance.linkLabel||'Abrir enlace configurado'}
    </a>:<Empty label="Configura una URL para este acceso directo" dark={dark}/>;
  if(sourceError)return <div role="alert" style={{color:dark?'#F7A0A0':'#BA3E44',fontSize:12,lineHeight:1.6}}>{sourceError}</div>;
  if(native)return native.kind==='analysis'?<ResolvedAdvancedVisualization widget={widget} result={native.analysis} dark={dark} actions={actions}/>:<ResolvedVisualization widget={widget} period={period} summary={native.summary} dark={dark} actions={actions}/>;
  if(!data)return <div aria-label="Cargando datos" style={{display:'flex',flexDirection:'column',gap:12,paddingTop:9}}>
    {[76,94,59].map((pct,i)=><div key={i} style={{width:pct+'%',height:i===0?23:11,borderRadius:5,background:dark?'#354151':'#EBEFF5'}}/>)}
  </div>;
  if(!data.complete)return <div role="alert" style={{padding:'12px 0',fontSize:12,color:dark?'#E7BC74':'#97671C'}}>
    {data.total>3000?'Esta consulta necesita leer más de 3.000 registros y no dispone de una agregación nativa compatible. Cambia la agrupación o el cálculo.':'La consulta no devolvió todos los registros. Prueba a actualizar los datos.'}
  </div>;
  if(widget.kind==='analysis')return <AdvancedVisualization widget={widget} data={data} period={period} dark={dark} actions={actions}/>;
  return <DatasetVisualization widget={widget} data={data} period={period} dark={dark} actions={actions}/>;
},sameChartProps);

function DatasetVisualization({widget,data,period,dark,actions}:{widget:DashboardWidget;data:Dataset;period:Period;dark:boolean;actions?:ChartActions}) {
  const summary=useMemo(()=>summarize(data,widget,period),[data,widget,period]);
  return <ResolvedVisualization widget={widget} period={period} summary={summary} dark={dark} actions={actions}/>;
}

function ResolvedVisualization({widget,period,summary,dark,actions}:{widget:DashboardWidget;period:Period;summary:Summary;dark:boolean;actions?:ChartActions}) {
  const appearance=normalizeAppearance(widget.appearance);
  const muted=appearance.foreground||(dark?'#AEBAD1':'#59687D');
  const chart=normalizeChartPresentation(appearance.chart);
  if(widget.kind==='kpi')return <div style={{display:'flex',flexDirection:'column',gap:7,textAlign:appearance.alignment}}>
    <strong style={{fontSize:appearance.valueSize,color:appearance.accent||appearance.foreground||undefined,lineHeight:1.15,fontWeight:650,letterSpacing:'-0.02em',
      fontVariantNumeric:'tabular-nums',overflowWrap:'anywhere'}}>{summary.value===null?'Sin valor':widget.appearance?formattedValue(summary.value,appearance,widget.aggregation):formatMetric(summary.value,widget.aggregation)}</strong>
    {chart.target!==null&&summary.value!==null&&Number.isFinite(summary.value)&&summary.value>=0&&<div style={{display:'grid',gap:5}}>
      <div aria-hidden="true" style={{height:6,background:dark?'#303B4B':'#EFF2F6',borderRadius:3,overflow:'hidden'}}><div style={{height:'100%',width:Math.min(100,summary.value/chart.target*100)+'%',background:appearance.accent||chartColor(0,dark,chart.palette)}}/></div>
      <span style={{fontSize:11,color:muted}}>Objetivo: {formattedValue(chart.target,appearance,widget.aggregation)}</span>
    </div>}
    {widget.compare&&widget.dateField&&(widget.periodOverride??period).key!=='all'&&<span style={{fontSize:11,color:muted}}>
      {(summary.previous!==null?metricDelta(summary.value,summary.previous):null)?.concat(' respecto al período anterior') ?? 'Sin comparación disponible'}
    </span>}
  </div>;
  if(!summary.points.length)return <Empty label="No hay registros para este período" dark={dark}/>;
  const format=(value:number|null)=>widget.appearance?formattedValue(value,appearance,widget.aggregation):formatMetric(value,widget.aggregation);
  const series=[{label:widget.aggregation==='count'?'Registros':'Valor',color:appearance.accent||chartColor(0,dark,chart.palette)}];
  const rows:ChartRow[]=summary.points.map((point,index)=>({key:String(index),label:point.name,values:[point.value],filters:categoryFilter(widget.groupBy,summary.groupValues?.[index])}));
  const groupingNote=summary.overlappingGroups&&<p style={{fontSize:11,color:muted,margin:'10px 0 0'}}>Un registro puede aparecer en varios grupos.</p>;
  const ranking=<HorizontalChart rows={rows} series={series} format={format} dark={dark} muted={muted} actions={actions} presentation={chart}/>;
  const validDonut=['count','sum'].includes(widget.aggregation)&&!summary.points.some(point=>point.value!==null&&point.value<0);
  return <div style={{display:'grid',gap:10,minWidth:0}}>
    {widget.kind==='donut'&&validDonut?<Donut rows={rows} dark={dark} accent={appearance.accent} showLegend={appearance.showLegend}
      recordCount={widget.aggregation==='count'?summary.value:null} format={format} actions={actions} presentation={chart}/>
      :widget.kind==='line'||widget.kind==='area'?<Timeline points={summary.points} kind={widget.kind} dark={dark} title={widget.title} accent={appearance.accent} format={format} presentation={chart}/>
      :widget.kind==='hour'&&chart.hourStyle==='heatmap'?<HourHeatmap rows={rows} series={series} format={format} dark={dark} presentation={chart}/>
      :widget.kind==='hour'?<ColumnChart rows={rows} series={series} format={format} dark={dark} actions={actions} presentation={chart}/>
      :ranking}
    {groupingNote}
  </div>;
}
