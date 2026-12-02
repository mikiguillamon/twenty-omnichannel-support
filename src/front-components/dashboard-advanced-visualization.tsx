import { useMemo } from 'react';
import { analysisRowFilters, type ChartActions } from '../lib/dashboard-exploration.ts';
import { ColumnChart, HorizontalChart, StackedChart, chartColor } from './dashboard-chart-primitives.tsx';
import { summarizeAdvanced, type AnalysisResult } from '../lib/dashboard-advanced-analytics.ts';
import { defaultAnalysisQuery, normalizeAppearance, normalizeChartPresentation, type WidgetAppearance } from '../lib/dashboard-advanced-config.ts';
import { canStackMetrics, stackChartValues } from '../lib/dashboard-chart-scale.ts';
import { type Dataset } from '../lib/dashboard-analytics.ts';
import type { DashboardWidget, Period } from '../lib/dashboard-model.ts';

export function formattedValue(value:number|null,appearance:WidgetAppearance,aggregation:string):string {
  if(value===null||!Number.isFinite(value))return 'Sin valor';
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
  const rows=result.rows.slice(0,query.maxRows).map(row=>({...row,filters:analysisRowFilters(query,row.key)}));
  const metricRows=query.mode==='metrics';
  const format=(value:number|null,column:number,row:number)=>formattedValue(value,appearance,
    metricRows?(query.metrics[row]?.aggregation??'count'):(result.columns[column]?.aggregation??'count'));
  const operations=metricRows?query.metrics.map(metric=>metric.aggregation):result.columns.map(column=>column.aggregation);
  const fields=query.metrics.map(metric=>metric.field);
  const mixed=new Set(operations).size>1;
  const chart=normalizeChartPresentation(appearance.chart);
  const stacked=query.visual==='stacked'||query.visual==='stackedPercent';
  const grouped=query.visual==='grouped'||query.visual==='groupedVertical';
  const validStack=stacked&&query.mode==='grouped'&&canStackMetrics(operations,fields,result.overlap)
    &&stackChartValues(rows.map(row=>row.values),query.visual==='stackedPercent')!==null;
  const series=result.columns.map((column,index)=>({label:column.label,
    color:(query.mode==='grouped'?query.metrics[index]?.color:undefined)||(index===0?appearance.accent:undefined)||chartColor(index,dark,chart.palette)}));
  const footer=<div style={{fontSize:12,lineHeight:1.5,color:muted}}>
    {result.recordCount.toLocaleString('es-ES')} registros
    {result.rows.length>rows.length&&' · '+rows.length+' de '+result.rows.length+' resultados'}
    {result.overlap&&<div>Un registro puede pertenecer a varias categorías.</div>}
  </div>;
  // Each scalar can measure a different unit (for example sales and minutes).
  // Without a unit contract, separate values are more faithful than a shared axis.
  if(metricRows&&(query.visual==='kpis'||query.visual==='table'||mixed||new Set(fields).size>1||stacked||grouped)){
    return <div style={{display:'grid',gap:15,minWidth:0}}>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,130px),1fr))',gap:18}}>
        {rows.map((row,index)=><div key={row.key} style={{minWidth:0,textAlign:appearance.alignment}}>
          <div style={{fontSize:12,color:muted,overflowWrap:'anywhere',marginBottom:5}}>{row.label}</div>
          <strong style={{fontSize:appearance.valueSize,color:query.metrics[index]?.color||appearance.accent||appearance.foreground||undefined,
            lineHeight:1.1,fontWeight:650,letterSpacing:'-.025em',fontVariantNumeric:'tabular-nums',overflowWrap:'anywhere'}}>
            {format(row.values[0],0,index)}
          </strong>
        </div>)}
      </div>{footer}
    </div>;
  }
  const countedUnits=operations.every(operation=>operation==='count'||operation==='distinct');
  const independent=result.columns.length>1&&!validStack&&(mixed||!grouped||(!countedUnits&&new Set(fields).size>1));
  return <div style={{display:'grid',gap:13,minWidth:0}}>
    {independent?<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,210px),1fr))',gap:22}}>
      {series.map((item,column)=><section key={column} aria-label={item.label} style={{minWidth:0,display:'grid',alignContent:'start',gap:6}}>
        <strong style={{fontSize:13,fontWeight:600,overflowWrap:'anywhere'}}>{item.label}</strong>
        <HorizontalChart rows={rows.map(row=>({...row,values:[row.values[column]]}))} series={[item]}
          format={(value,_column,row)=>format(value,column,row)} dark={dark} actions={actions} presentation={chart}/>
      </section>)}
    </div>:validStack?<StackedChart rows={rows} series={series} format={format} dark={dark}
      percent={query.visual==='stackedPercent'} showLegend={appearance.showLegend} actions={actions}/>
      :query.visual==='vertical'||query.visual==='groupedVertical'?<ColumnChart rows={rows} series={series} format={format}
        dark={dark} showLegend={appearance.showLegend} actions={actions} presentation={chart}/>
      :<HorizontalChart rows={rows} series={series} format={format} dark={dark}
        showLegend={appearance.showLegend} muted={muted} actions={actions} presentation={chart}/>}
    {footer}
  </div>;
}
