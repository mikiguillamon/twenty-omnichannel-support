import { memo, useMemo, useState } from 'react';
import { categoryFilter, type ChartActions } from '../lib/dashboard-exploration.ts';
import { chartScale, chartSegments } from '../lib/dashboard-chart-scale.ts';
import { arc, area, curveMonotoneX, line, pie } from 'd3-shape';
import { axisLabel, CategoryLabel, ColumnChart, HorizontalChart, HourHeatmap, chartTicks, chartColor, type ChartRow } from './dashboard-chart-primitives.tsx';
import { AdvancedVisualization, ResolvedAdvancedVisualization, formattedValue } from './dashboard-advanced-visualization.tsx';
import { normalizeAppearance, normalizeChartPresentation, safeDashboardUrl, type ChartPresentation } from '../lib/dashboard-advanced-config.ts';
import { summarize, formatMetric, metricDelta, type Dataset, type Point, type Summary } from '../lib/dashboard-analytics.ts';
import type { NativeDashboardResult } from '../lib/dashboard-native-analytics.ts';
import { type DashboardWidget, type Period } from '../lib/dashboard-model.ts';

// D3 computes the geometry in the worker. React renders the SVG through Twenty.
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
  return <div role="status" style={{minHeight:64,flex:'1 1 auto',display:'flex',justifyContent:'center',alignItems:'center',
    textAlign:'center',padding:18,fontSize:12,color:dark?'#AEBAD1':'#67758A',
    background:dark?'#293440':'#F7F9FC',borderRadius:8}}>{label}</div>;
}
function Donut({rows,dark,recordCount,accent,showLegend,format,actions,presentation}:{
  rows:ChartRow[];dark:boolean;recordCount:number|null;accent?:string;showLegend:boolean;
  format:(value:number|null)=>string;actions?:ChartActions;presentation:ChartPresentation;
}){
  const [picked,setPicked]=useState<string>();
  const [highlighted,setHighlighted]=useState<string>();
  const ranked=rows.filter(row=>(row.values[0]??0)>0).sort((a,b)=>b.values[0]!-a.values[0]!);
  const primary=ranked.slice(0,5);
  const rest=rows.filter(row=>!primary.includes(row));
  const tail=ranked.slice(5).reduce((sum,row)=>sum+row.values[0]!,0);
  const total=primary.reduce((sum,row)=>sum+row.values[0]!,tail);
  const parts=tail>0?[...primary,{key:'others',label:'Otros',values:[tail]}]:primary;
  const color=(index:number)=>index===0&&accent?accent:chartColor(index,dark,presentation.palette);
  if(!total||!Number.isFinite(total))return <HorizontalChart rows={rows} series={[{label:'Valor',color:color(0)}]} format={format} dark={dark} actions={actions} presentation={presentation}/>;
  const segments=pie<ChartRow>().sort(null).value(row=>row.values[0]!).padAngle(parts.length>1?.035:0)(parts);
  const sector=arc<typeof segments[number]>().innerRadius(56).outerRadius(72).cornerRadius(4);
  const activeKey=highlighted??picked;
  const current=parts.find(row=>row.key===activeKey);
  const muted=dark?'#AEBAD1':'#59687D';
  const display=current?format(current.values[0]):compact(recordCount??total);
  const label=current?.label??(recordCount===null?'Suma':'Registros');
  return <div className="omni-chart-donut">
    <div className="omni-chart-donut__main">
      <div className="omni-chart-donut__figure">
        <svg viewBox="-80 -80 160 160" role="img"
          aria-label={'Distribución: '+parts.map(row=>row.label+' '+format(row.values[0])).join(', ')}
          style={{width:'100%',height:'100%',display:'block'}} onPointerLeave={()=>setHighlighted(undefined)}>
          {segments.map((segment,index)=><path key={segment.data.key} d={sector(segment)??''} fill={color(index)}
            opacity={activeKey && activeKey!==segment.data.key ? .32 : 1} onPointerEnter={()=>setHighlighted(segment.data.key)}
            onClick={()=>setPicked(previous=>previous===segment.data.key?undefined:segment.data.key)}>
            <title>{segment.data.label+' · '+format(segment.data.values[0])}</title>
          </path>)}
        </svg>
        <div className="omni-chart-donut__center">
          <strong title={display}>{display}</strong><span style={{color:muted}} title={label}>{label}</span>
        </div>
      </div>
      {showLegend&&<div className="omni-chart-donut__legend">
        {parts.map((row,index)=><div key={row.key} className="omni-chart-donut__key" data-highlight={current?.key===row.key?'true':'false'}
          onPointerEnter={()=>setHighlighted(row.key)} onPointerLeave={()=>setHighlighted(undefined)}>
          <span aria-hidden="true" className="omni-chart-swatch" style={{background:color(index)}}/>
          <CategoryLabel row={row} actions={actions} onHighlight={active=>setHighlighted(active?row.key:undefined)}/>
          <strong title={format(row.values[0])}>{compact(100*row.values[0]!/total)} %</strong>
        </div>)}
      </div>}
    </div>
    {!!rest.length&&<details className="omni-chart-donut__remainder">
      <summary>Más categorías ({rest.length})</summary>
      <HorizontalChart rows={rest} series={[{label:'Valor',color:color(1)}]} format={format} dark={dark} actions={actions} presentation={presentation}/>
    </details>}
  </div>;
}

function Timeline({points,kind,dark,title,accent,format,presentation,wholeValues}:{
  points:Point[];kind:'line'|'area';dark:boolean;title:string;accent?:string;format:(value:number|null)=>string;presentation:ChartPresentation;wholeValues:boolean;
}){
  const [picked,setPicked]=useState<number|null>(null);
  const [hovered,setHovered]=useState<number|null>(null);
  const segments=useMemo(()=>chartSegments(points),[points]);
  const scale=useMemo(()=>chartScale(points.map(point=>point.value),presentation),[points,presentation.minimum,presentation.maximum,presentation.target]);
  if(!segments.length)return <Empty label="Sin valores para este período" dark={dark}/>;
  const selected=Math.min(hovered??picked??points.length-1,points.length-1);
  const current=points[selected];
  const x=(index:number)=>points.length===1?150:4+index/(points.length-1)*292;
  const y=(value:number)=>5+(100-scale.position(value))*0.9;
  const stroke=accent||chartColor(0,dark,presentation.palette);
  const muted=dark?'#AEBAD1':'#59687D';
  const ticks=chartTicks(scale,4,wholeValues);
  const surface=dark?'#20232B':'#FFFFFF';
  const linePath=line<{index:number;value:number}>().x(p=>x(p.index)).y(p=>y(p.value)).curve(curveMonotoneX);
  const areaPath=area<{index:number;value:number}>().x(p=>x(p.index)).y0(y(0)).y1(p=>y(p.value)).curve(curveMonotoneX);
  const markers=segments.filter(segment=>segment.length===1).map(segment=>segment[0]);
  const currentValue=current.value===null?'Sin valor':format(current.value);
  const dateLabels=[...new Set([0,Math.floor((points.length-1)/2),points.length-1])];
  return <div className="omni-chart-timeline" style={{color:muted}}>
    <div className="omni-chart-readout">
      <span>{current.name}</span><strong style={{color:stroke}}>{currentValue}</strong>
      {presentation.target!==null&&<span className="omni-chart-target">Objetivo {format(presentation.target)}</span>}
    </div>
    <div className="omni-chart-timeline__grid">
      <div className="omni-chart-timeline__axis" aria-hidden="true">
        {ticks.map(value=><span key={value} style={{top:y(value)+'%'}}>{axisLabel(value)}</span>)}
      </div>
      <div className="omni-chart-timeline__plot">
        <svg viewBox="0 0 300 100" preserveAspectRatio="none" role="img" aria-label={title+' · evolución temporal'}
          style={{display:'block',width:'100%',height:'100%',overflow:'visible'}}>
          {presentation.grid&&ticks.map(value=><line key={value} x1={0} x2={300} y1={y(value)} y2={y(value)}
            stroke={dark?'#3A4252':'#E6EAF0'} style={{vectorEffect:'non-scaling-stroke'}}/>)}
          {presentation.target!==null&&<line x1={0} x2={300} y1={y(presentation.target)} y2={y(presentation.target)}
            stroke={muted} strokeDasharray="4 4" style={{vectorEffect:'non-scaling-stroke'}}/>}
          {segments.map((segment,index)=><g key={index}>
            {kind==='area'&&segment.length>1&&<path d={areaPath(segment)??''} fill={stroke} opacity={0.14}/>}
            {segment.length>1&&<path d={linePath(segment)??''} fill="none" stroke={stroke} strokeWidth="2.25"
              strokeLinejoin="round" strokeLinecap="round" style={{vectorEffect:'non-scaling-stroke'}}/>}
          </g>)}
          {points.length>1&&<line x1={x(selected)} x2={x(selected)} y1={3} y2={97}
            stroke={stroke} opacity={0.44} strokeDasharray="3 4" style={{vectorEffect:'non-scaling-stroke'}}/>}
        </svg>
        {markers.map(point=><span key={point.index} aria-hidden="true" className="omni-chart-point" style={{left:x(point.index)/3+'%',top:y(point.value)+'%',background:stroke}}/>)}
        {current.value!==null&&<span aria-hidden="true" className="omni-chart-point omni-chart-point--active"
          style={{left:x(selected)/3+'%',top:y(current.value)+'%',background:surface,borderColor:stroke}}/>}
        {points.length>1&&<div aria-hidden="true" className="omni-chart-timeline__targets" onPointerLeave={()=>setHovered(null)}>
          {points.map((point,index)=><span key={index} onPointerEnter={()=>setHovered(index)}
            onClick={()=>setPicked(index)} title={point.name+' · '+(point.value===null?'Sin valor':format(point.value))}/>)}
        </div>}
      </div>
      <div className="omni-chart-timeline__dates" aria-hidden="true">
        {dateLabels.map((i,n)=><span key={i} data-middle={dateLabels.length===3&&n===1?'true':'false'}>{points[i].name}</span>)}
      </div>
    </div>
    {points.length>1&&<input className="omni-chart-timeline__keyboard" type="range" min={0} max={points.length-1} step={1} value={selected}
      aria-label="Consultar valor por fecha" aria-valuetext={current.name+' · '+currentValue}
      onChange={event=>{setHovered(null);setPicked(Number(event.target.value));}} style={{accentColor:stroke}}/>}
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
  if(widget.kind==='kpi')return <div className="omni-chart-kpi" style={{textAlign:appearance.alignment}}>
    <strong style={{fontSize:appearance.valueSize,color:appearance.accent||appearance.foreground||undefined,lineHeight:1.15,fontWeight:660,letterSpacing:'-0.035em',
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
  const wholeValues=widget.aggregation==='count'||widget.aggregation==='distinct';
  const validDonut=['count','sum'].includes(widget.aggregation)&&!summary.points.some(point=>point.value!==null&&point.value<0);
  return <div className="omni-chart-content">
    {widget.kind==='donut'&&validDonut?<Donut rows={rows} dark={dark} accent={appearance.accent} showLegend={appearance.showLegend}
      recordCount={widget.aggregation==='count'?summary.value:null} format={format} actions={actions} presentation={chart}/>
      :widget.kind==='line'||widget.kind==='area'?<Timeline points={summary.points} kind={widget.kind} dark={dark} title={widget.title} accent={appearance.accent} format={format} presentation={chart} wholeValues={wholeValues}/>
      :widget.kind==='hour'&&chart.hourStyle==='heatmap'?<HourHeatmap rows={rows} series={series} format={format} dark={dark} presentation={chart}/>
      :widget.kind==='hour'?<ColumnChart rows={rows} series={series} format={format} dark={dark} actions={actions} presentation={chart} wholeValues={wholeValues}/>
      :ranking}
    {groupingNote}
  </div>;
}
