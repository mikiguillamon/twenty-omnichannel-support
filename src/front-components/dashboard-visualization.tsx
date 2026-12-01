import { useMemo } from 'react';
import { categoryFilter, type ChartActions } from '../lib/dashboard-exploration.ts';
import type { DashboardFilter } from '../lib/dashboard-model.ts';
import { chartScale, chartSegments, donutSegments } from '../lib/dashboard-chart-scale.ts';
import { ChartDataTable, ColumnChart, HorizontalChart, HourHeatmap, chartColor, type ChartRow } from './dashboard-chart-primitives.tsx';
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
const readable = (name:string) => name.length > 16 ? name.slice(0,14)+'…' : name;

function Empty({label, dark}:{label:string;dark:boolean}) {
  return <div role="status" style={{minHeight:150,display:'flex',justifyContent:'center',alignItems:'center',
    textAlign:'center',padding:18,fontSize:12,color:dark?'#AEBAD1':'#67758A',
    background:dark?'#293440':'#F7F9FC',borderRadius:8}}>{label}</div>;
}
function Donut({points,dark,recordCount,overlapping,accent,showLegend,format,background,actions,presentation}:{points:{name:string;value:number;filters?:DashboardFilter[]}[];dark:boolean;recordCount:number|null;overlapping:boolean;accent?:string;showLegend:boolean;format:(value:number)=>string;background:string;actions?:ChartActions;presentation?:ChartPresentation}) {
  const total=points.reduce((acc,p)=>acc+p.value,0);
  if(!Number.isFinite(total)||total<=0)return <Empty label="No hay una distribución positiva para representar" dark={dark}/>;
  const main=points.slice(0,5);
  const other=points.slice(5).reduce((acc,p)=>acc+p.value,0);
  const parts=other>0?[...main,{name:'Otros',value:other,filters:undefined}]:main;
  const segments=donutSegments(parts.map(point=>point.value));
  if(!segments)return <Empty label="No hay una distribución positiva para representar" dark={dark}/>;
  const chart=normalizeChartPresentation(presentation);
  const fill=(index:number)=>index===0&&accent?accent:chartColor(index,dark,chart.palette);
  return <div style={{display:'flex',alignItems:'center',gap:20,flexWrap:'wrap'}}>
    <svg viewBox="0 0 160 160" role="img" aria-label={'Distribución en '+parts.length+' grupos; consulta la tabla para los valores exactos'} style={{width:156,maxWidth:'100%',height:'auto',flexShrink:0}}>
      <circle cx="80" cy="80" r="61" fill="none" stroke={dark?'#303B4B':'#EFF2F6'} strokeWidth="17"/>
      {segments.map((segment,index)=><circle key={index} cx="80" cy="80" r="61" fill="none" stroke={fill(index)} strokeWidth="17" pathLength="100" strokeDasharray={Math.max(0,segment.size-(segments.length>1?.8:0))+' '+(100-Math.max(0,segment.size-(segments.length>1?.8:0)))} strokeDashoffset={-segment.start} transform="rotate(-90 80 80)"><title>{parts[index].name+': '+format(parts[index].value)}</title></circle>)}
      <text x="80" y="80" fill="currentColor" textAnchor="middle" fontSize="22" fontWeight="650">{compact(recordCount??total)}</text>
      <text x="80" y="96" fill="currentColor" opacity=".75" textAnchor="middle" fontSize="10">{recordCount===null?'Suma de grupos':'Registros'}</text>
    </svg>
    {showLegend&&<div style={{display:'flex',flexDirection:'column',gap:9,flex:'1 1 155px',minWidth:0}}>
      {parts.map((point,i)=><div key={i} style={{display:'grid',gridTemplateColumns:'9px minmax(0,1fr) auto',alignItems:'center',gap:7,fontSize:12}}>
        <span aria-hidden="true" style={{width:9,height:9,borderRadius:2,background:fill(i)}}/>
        <span style={{overflowWrap:'anywhere'}}>{actions&&point.filters?.length?<button type="button" aria-label={'Filtrar por '+point.name} onClick={()=>actions.filter(point.filters!)} style={{font:'inherit',color:'inherit',border:0,background:'transparent',textAlign:'left',padding:'4px 0',minHeight:24,cursor:'pointer',textDecoration:'underline',textUnderlineOffset:3,overflowWrap:'anywhere'}}>{point.name}</button>:point.name}</span>
        <span style={{textAlign:'end',fontVariantNumeric:'tabular-nums',whiteSpace:'nowrap'}}><strong>{new Intl.NumberFormat('es-ES',{maximumFractionDigits:1}).format(point.value/total*100)}%</strong> · {format(point.value)}</span>
      </div>)}
    </div>}
    {overlapping&&<p style={{fontSize:11,margin:0}}>Los porcentajes se calculan sobre la suma de los grupos, no sobre los registros únicos.</p>}
  </div>;
}
function Timeline({points,kind,dark,title,accent,format,presentation}:{points:Point[];kind:'line'|'area';dark:boolean;title:string;accent?:string;format:(value:number|null)=>string;presentation?:ChartPresentation}) {
  const segments=chartSegments(points);
  if(!segments.length)return <Empty label="No hay valores calculables en el período seleccionado" dark={dark}/>;
  const chart=normalizeChartPresentation(presentation);
  const scale=chartScale(points.map(point=>point.value),chart);
  const w=660,h=215,left=64,right=16,top=18,bottom=37;
  const chartW=w-left-right,chartH=h-top-bottom;
  const x=(i:number)=>left+(points.length<=1?chartW/2:i*chartW/(points.length-1));
  const y=(v:number)=>top+chartH*(1-scale.position(v)/100);
  const muted=dark?'#AEBAD1':'#59687D',grid=dark?'#46536A':'#DCE3ED',stroke=accent||chartColor(0,dark,chart.palette);
  const markers=[...new Set([0,Math.round((points.length-1)/4),Math.round((points.length-1)/2),Math.round((points.length-1)*3/4),points.length-1])];
  // Every tick is interpolated in normalized space so a wide signed range stays finite.
  const ticks=[...new Set([scale.min,scale.min*.75+scale.max*.25,scale.min*.5+scale.max*.5,scale.min*.25+scale.max*.75,scale.max,0])].sort((a,b)=>a-b);
  return <div style={{width:'100%',overflowX:'auto'}}>
    <svg viewBox={'0 0 '+w+' '+h} role="img" aria-label={title+' · evolución temporal; consulta la tabla para los valores exactos'} style={{display:'block',width:'100%',minWidth:300,height:'auto'}}>
      {ticks.filter((v,i)=>v===0||!ticks.some((other,j)=>j<i&&Math.abs(y(v)-y(other))<14)||v===scale.max).map((v,i)=><g key={i}>
        {(chart.grid||v===0)&&<line x1={left} x2={w-right} y1={y(v)} y2={y(v)} stroke={v===0?muted:grid} strokeDasharray={v===0?'0':'3 5'}/>}
        <text x={left-8} y={y(v)+4} fill={muted} fontSize="11" textAnchor="end">{compact(v)}</text>
      </g>)}
      {chart.target!==null&&<g><line x1={left} x2={w-right} y1={y(chart.target)} y2={y(chart.target)} stroke={muted} strokeDasharray="5 3"/><title>{'Objetivo: '+format(chart.target)}</title></g>}
      {segments.map((segment,index)=>{
        const path=segment.map((point,i)=>(i===0?'M':'L')+x(point.index).toFixed(2)+' '+y(point.value).toFixed(2)).join(' ');
        const first=segment[0],last=segment[segment.length-1];
        const area=path+' L '+x(last.index)+' '+y(0)+' L '+x(first.index)+' '+y(0)+' Z';
        return <g key={index}>
          {kind==='area'&&segment.length>1&&<path d={area} fill={stroke} opacity={0.12}/>}
          <path d={path} stroke={stroke} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" fill="none"/>
          {segment.filter((_,i)=>segment.length<=16||i===0||i===segment.length-1).map(point=><circle key={point.index} cx={x(point.index)} cy={y(point.value)} r="3" fill={stroke}><title>{points[point.index].name+': '+format(point.value)}</title></circle>)}
        </g>;
      })}
      {markers.map(i=><text key={i} x={x(i)} y={h-10} fontSize="11" fill={muted} textAnchor={i===0?'start':i===points.length-1?'end':'middle'}>{readable(points[i].name)}</text>)}
    </svg>
  </div>;
}

export function DashboardVisualization({widget,period,data,native,sourceError,dark,actions}:Props) {
  const appearance=normalizeAppearance(widget.appearance);
  const muted=appearance.foreground||(dark?'#AEBAD1':'#66758A');
  const url=safeDashboardUrl(widget.url);
  if(widget.kind==='text')return <p style={{fontSize:13,lineHeight:1.7,color:muted,textAlign:appearance.alignment,whiteSpace:'pre-wrap',margin:0}}>{widget.text||'Añade contenido a este bloque.'}</p>;
  if(widget.kind==='shortcut')return url
    ?<a href={url} target="_blank" rel="noopener noreferrer" style={{fontSize:13,fontWeight:600,color:appearance.accent||chartColor(0,dark),textDecoration:'underline',textUnderlineOffset:3}}>
      {appearance.linkLabel||'Abrir enlace configurado'}
    </a>:<Empty label="Configura una URL para este acceso directo" dark={dark}/>;
  if(sourceError)return <div role="alert" style={{color:dark?'#F7A0A0':'#BA3E44',fontSize:12,lineHeight:1.6}}>{sourceError}</div>;
  if(native)return native.kind==='analysis'?<ResolvedAdvancedVisualization widget={widget} result={native.analysis} dark={dark} actions={actions}/>:<ResolvedVisualization widget={widget} summary={native.summary} dark={dark} actions={actions}/>;
  if(!data)return <div aria-label="Cargando datos" style={{display:'flex',flexDirection:'column',gap:12,paddingTop:9}}>
    {[76,94,59].map((pct,i)=><div key={i} style={{width:pct+'%',height:i===0?23:11,borderRadius:5,background:dark?'#354151':'#EBEFF5'}}/>)}
  </div>;
  if(!data.complete)return <div role="alert" style={{padding:'12px 0',fontSize:12,color:dark?'#E7BC74':'#97671C'}}>
    {data.total>3000?'Esta consulta necesita leer más de 3.000 registros y no dispone de una agregación nativa compatible. Cambia la agrupación o el cálculo.':'La consulta no devolvió todos los registros. Prueba a actualizar los datos.'}
  </div>;
  if(widget.kind==='analysis')return <AdvancedVisualization widget={widget} data={data} period={period} dark={dark} actions={actions}/>;
  return <DatasetVisualization widget={widget} data={data} period={period} dark={dark} actions={actions}/>;
}

function DatasetVisualization({widget,data,period,dark,actions}:{widget:DashboardWidget;data:Dataset;period:Period;dark:boolean;actions?:ChartActions}) {
  const summary=useMemo(()=>summarize(data,widget,period),[data,widget,period]);
  return <ResolvedVisualization widget={widget} summary={summary} dark={dark} actions={actions}/>;
}

function ResolvedVisualization({widget,summary,dark,actions}:{widget:DashboardWidget;summary:Summary;dark:boolean;actions?:ChartActions}) {
  const appearance=normalizeAppearance(widget.appearance);
  const muted=appearance.foreground||(dark?'#AEBAD1':'#59687D');
  const chart=normalizeChartPresentation(appearance.chart);
  if(widget.kind==='kpi')return <div style={{display:'flex',flexDirection:'column',gap:7,minHeight:67,textAlign:appearance.alignment}}>
    <strong style={{fontSize:appearance.valueSize,color:appearance.accent||appearance.foreground||undefined,lineHeight:1.15,fontWeight:650,letterSpacing:'-0.02em',
      fontVariantNumeric:'tabular-nums'}}>{widget.appearance?formattedValue(summary.value,appearance,widget.aggregation):formatMetric(summary.value,widget.aggregation)}</strong>
    {chart.target!==null&&summary.value!==null&&Number.isFinite(summary.value)&&summary.value>=0&&<div style={{display:'grid',gap:5}}>
      <div aria-hidden="true" style={{height:6,background:dark?'#303B4B':'#EFF2F6',borderRadius:3,overflow:'hidden'}}><div style={{height:'100%',width:Math.min(100,summary.value/chart.target*100)+'%',background:appearance.accent||chartColor(0,dark,chart.palette)}}/></div>
      <span style={{fontSize:11,color:muted}}>Objetivo: {formattedValue(chart.target,appearance,widget.aggregation)}</span>
    </div>}
    {widget.compare&&<span style={{fontSize:11,color:muted}}>
      {(summary.previous!==null?metricDelta(summary.value,summary.previous):null)?.concat(' respecto al período anterior') ?? 'Sin comparación disponible'}
    </span>}
  </div>;
  if(!summary.points.length)return <Empty label="No hay registros para este período" dark={dark}/>;
  const format=(value:number|null)=>widget.appearance?formattedValue(value,appearance,widget.aggregation):formatMetric(value,widget.aggregation);
  const series=[{label:widget.aggregation==='count'?'Registros':'Valor',color:appearance.accent||chartColor(0,dark,chart.palette)}];
  const rows:ChartRow[]=summary.points.map((point,index)=>({key:String(index),label:point.name,values:[point.value],filters:categoryFilter(widget.groupBy,summary.groupValues?.[index])}));
  const groupingNote=summary.overlappingGroups&&<p style={{fontSize:11,color:muted,margin:'10px 0 0'}}>Un registro puede aparecer en varios grupos.</p>;
  if(widget.kind==='table')return <><ChartDataTable rows={rows} series={series} format={format} dark={dark} actions={actions}/>{groupingNote}</>;
  if(widget.kind==='donut'&&(!['count','sum'].includes(widget.aggregation)||summary.points.some(point=>point.value!==null&&point.value<0)))return <><p role="status" style={{fontSize:12,color:muted}}>Un gráfico circular requiere valores no negativos y aditivos. Se muestran los datos en tabla.</p><ChartDataTable rows={rows} series={series} format={format} dark={dark} actions={actions}/></>;
  const visibleRows=widget.kind==='bar'?rows.slice(0,20):rows;
  return <div style={{display:'grid',gap:10,minWidth:0}}>
    {widget.kind==='donut'?<Donut points={summary.points.flatMap((point,index)=>point.value===null?[]:[{name:point.name,value:point.value,filters:rows[index].filters}])} dark={dark} accent={appearance.accent} showLegend={appearance.showLegend} recordCount={widget.aggregation==='count'?summary.value:null} overlapping={summary.overlappingGroups} format={format} background={appearance.background||(dark?'#252D38':'#FFFFFF')} actions={actions} presentation={chart}/>
      :widget.kind==='line'||widget.kind==='area'?<Timeline points={summary.points} kind={widget.kind} dark={dark} title={widget.title} accent={appearance.accent} format={format} presentation={chart}/>
      :widget.kind==='hour'&&chart.hourStyle==='heatmap'?<HourHeatmap rows={visibleRows} series={series} format={format} dark={dark} presentation={chart}/>
      :widget.kind==='hour'?<ColumnChart rows={visibleRows} series={series} format={format} dark={dark} actions={actions} presentation={chart}/>
      :<HorizontalChart rows={visibleRows} series={series} format={format} dark={dark} muted={muted} actions={actions} presentation={chart}/>}
    {visibleRows.length<rows.length&&<p style={{fontSize:11,color:muted,margin:0}}>Mostrando {visibleRows.length} de {rows.length} grupos. Todos están disponibles en la tabla.</p>}
    {rows.some(row=>row.values.includes(null))&&<p style={{fontSize:11,color:muted,margin:0}}>— indica que no hay un valor calculable; no equivale a cero.</p>}
    <ChartDataTable rows={rows} series={series} format={format} dark={dark} collapsible actions={actions}/>
    {widget.kind!=='donut'&&groupingNote}
  </div>;
}
