import { useMemo } from 'react';
import { analysisRowFilters, type ChartActions } from '../lib/dashboard-exploration.ts';
import { ChartDataTable, ColumnChart, HorizontalChart, StackedChart, chartColor } from './dashboard-chart-primitives.tsx';
import { summarizeAdvanced, type AnalysisResult } from '../lib/dashboard-advanced-analytics.ts';
import { defaultAnalysisQuery, normalizeAppearance, normalizeChartPresentation, type WidgetAppearance } from '../lib/dashboard-advanced-config.ts';
import { canStackMetrics, stackChartValues } from '../lib/dashboard-chart-scale.ts';
import { type Dataset } from '../lib/dashboard-analytics.ts';
import type { DashboardWidget, Period } from '../lib/dashboard-model.ts';

export function formattedValue(value:number|null,appearance:WidgetAppearance,aggregation:string):string {
  if(value===null||!Number.isFinite(value))return '—';
  const digits=appearance.decimals<0?(aggregation==='count'||aggregation==='distinct'?0:2):appearance.decimals;
  const text=new Intl.NumberFormat('es-ES',{notation:appearance.compact?'compact':'standard',maximumFractionDigits:digits,...(appearance.decimals>=0?{minimumFractionDigits:digits}:{})}).format(value);
  return appearance.prefix+text+(aggregation==='percent'||aggregation==='ratio'?' %':'')+appearance.suffix;
}
export function AdvancedVisualization({widget,data,period,dark,actions}:{widget:DashboardWidget;data:Dataset;period:Period;dark:boolean;actions?:ChartActions}){
  const appearance=normalizeAppearance(widget.appearance);
  const muted=appearance.foreground||(dark?'#AEBAD1':'#59687D');
  const calculation=useMemo(()=>{
    try{return {result:summarizeAdvanced(data,widget,period)};}
    catch(error){return {error:error instanceof Error?error.message:'DASHBOARD_ANALYSIS_INVALID'};}
  },[data,widget,period]);
  if(!calculation.result)return <p role="alert" style={{fontSize:12,color:muted}}>{calculation.error==='DASHBOARD_ANALYSIS_LIMIT'?'Demasiadas combinaciones. Reduce campos o aplica filtros.':'No se puede calcular esta consulta. Revisa los campos y las métricas.'}</p>;
  return <ResolvedAdvancedVisualization widget={widget} result={calculation.result} dark={dark} actions={actions}/>;
}

export function ResolvedAdvancedVisualization({widget,result,dark,actions}:{widget:DashboardWidget;result:AnalysisResult;dark:boolean;actions?:ChartActions}){
  const appearance=normalizeAppearance(widget.appearance),query=widget.query??defaultAnalysisQuery();
  const muted=appearance.foreground||(dark?'#AEBAD1':'#59687D');
  if(!result.rows.length)return <p role="status" style={{fontSize:12,color:muted}}>No hay resultados para los filtros seleccionados.</p>;
  const allRows=result.rows.map(row=>({...row,filters:analysisRowFilters(query,row.key)}));
  const rows=allRows.slice(0,query.maxRows);
  const format=(value:number|null,column:number,row:number)=>formattedValue(value,appearance,query.mode==='metrics'?(query.metrics[row]?.aggregation??'count'):(result.columns[column]?.aggregation??'count'));
  const operations=query.mode==='metrics'?query.metrics.map(metric=>metric.aggregation):result.columns.map(column=>column.aggregation);
  const mixed=new Set(operations).size>1;
  const chart=normalizeChartPresentation(appearance.chart);
  const stacked=query.visual==='stacked'||query.visual==='stackedPercent';
  const grouped=query.visual==='grouped'||query.visual==='groupedVertical'||stacked;
  const validStack=!stacked||(query.mode==='grouped'&&canStackMetrics(operations,query.metrics.map(metric=>metric.field),result.overlap)&&stackChartValues(rows.map(row=>row.values),query.visual==='stackedPercent')!==null);
  const kpis=query.visual==='kpis'&&query.mode==='metrics';
  const table=query.visual==='table'||(!kpis&&(mixed||(result.columns.length!==1&&!grouped)||(grouped&&query.mode!=='grouped')||query.visual==='kpis'||!validStack));
  const series=result.columns.map((column,index)=>({label:column.label,color:(query.mode==='grouped'?query.metrics[index]?.color:undefined)||(index===0?appearance.accent:undefined)||chartColor(index,dark,chart.palette)}));
  const footer=<div style={{display:'grid',gap:4,fontSize:11,color:muted}}>
    <span>{result.recordCount.toLocaleString('es-ES')} registros analizados{result.rows.length>rows.length?' · Mostrando '+rows.length+' de '+result.rows.length+' resultados':''}</span>
    {result.overlap&&<span>Un registro puede contribuir a varias categorías; los porcentajes pueden superar el 100 % en conjunto.</span>}
    {query.visual!=='table'&&table&&<span>Se muestra una tabla: la visualización seleccionada no es compatible con los cálculos o agrupaciones de esta consulta.</span>}
    {!table&&!kpis&&grouped&&<span>Escala compartida. Compara únicamente métricas expresadas en la misma unidad.</span>}
    {rows.some(row=>row.values.includes(null))&&<span>— indica que no hay un valor calculable; no equivale a cero.</span>}
  </div>;
  if(kpis)return <div style={{display:'grid',gap:12}}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 138px),1fr))',gap:14}}>
      {rows.map((row,index)=><div key={row.key} style={{minWidth:0,textAlign:appearance.alignment}}>
        <div style={{fontSize:12,color:muted,overflowWrap:'anywhere',marginBottom:5}}>{row.label}</div>
        <strong style={{fontSize:appearance.valueSize,color:query.metrics[index]?.color||appearance.accent||appearance.foreground||undefined,fontWeight:650,fontVariantNumeric:'tabular-nums',overflowWrap:'anywhere'}}>{format(row.values[0],0,index)}</strong>
      </div>)}
    </div>{footer}
  </div>;
  return <div style={{display:'grid',gap:12,minWidth:0}}>
    {table?<ChartDataTable rows={rows} series={series} format={format} dark={dark} actions={actions} exportRows={allRows}/>:<>
      {stacked?<StackedChart rows={rows} series={series} format={format} dark={dark} percent={query.visual==='stackedPercent'} showLegend={appearance.showLegend} actions={actions}/>:query.visual==='vertical'||query.visual==='groupedVertical'
        ?<ColumnChart rows={rows} series={series} format={format} dark={dark} showLegend={appearance.showLegend} actions={actions} presentation={chart}/>
        :<HorizontalChart rows={rows} series={series} format={format} dark={dark} showLegend={appearance.showLegend} muted={muted} actions={actions} presentation={chart}/>}
      <ChartDataTable rows={rows} series={series} format={format} dark={dark} collapsible actions={actions} exportRows={allRows}/>
    </>}
    {footer}
  </div>;
}
