import { t, useLocale } from 'twenty-sdk/front-component';
import { useMemo } from 'react';
import { analysisRowFilters, type ChartActions } from '../lib/dashboard-exploration.ts';
import { ColumnChart, HorizontalChart, StackedChart, chartColor, type ChartFormat, type ChartRow, type ChartSeries } from './dashboard-chart-primitives.tsx';
import { ChartMetricInspection } from './dashboard-chart-inspection.tsx';
import { summarizeAdvanced, type AnalysisResult } from '../lib/dashboard-advanced-analytics.ts';
import { analysisVisual, defaultAnalysisQuery, normalizeAppearance, normalizeChartPresentation, type WidgetAppearance } from '../lib/dashboard-advanced-config.ts';
import { canStackMetrics, stackChartValues } from '../lib/dashboard-chart-scale.ts';
import { type Dataset } from '../lib/dashboard-analytics.ts';
import type { DashboardWidget, Period } from '../lib/dashboard-model.ts';

export function formattedValue(value:number|null,appearance:WidgetAppearance,aggregation:string,locale:string):string {
  if(value===null||!Number.isFinite(value))return t('No value');
  const digits=appearance.decimals<0?(aggregation==='count'||aggregation==='distinct'?0:2):appearance.decimals;
  const text=new Intl.NumberFormat(locale,{notation:appearance.compact?'compact':'standard',maximumFractionDigits:digits,...(appearance.decimals>=0?{minimumFractionDigits:digits}:{})}).format(value);
  return appearance.prefix+text+(aggregation==='percent'||aggregation==='ratio'?' %':'')+appearance.suffix;
}
export function AdvancedVisualization({widget,data,period,dark,actions}:{widget:DashboardWidget;data:Dataset;period:Period;dark:boolean;actions?:ChartActions}){
  const appearance=normalizeAppearance(widget.appearance);
  const muted=appearance.foreground||(dark?'#AEBAD1':'#59687D');
  const calculation=useMemo(()=>{
    try{return {result:summarizeAdvanced(data,widget,period)};}
    catch(error){return {error:error instanceof Error?error.message:'DASHBOARD_ANALYSIS_INVALID'};}
  },[data,widget,period]);
  if(!calculation.result)return <p role="alert" style={{fontSize:12,color:muted}}>{calculation.error==='DASHBOARD_ANALYSIS_LIMIT'?t('Too many combinations. Use fewer fields or apply filters.'):t('Could not calculate this query. Check the fields and metrics.')}</p>;
  return <ResolvedAdvancedVisualization widget={widget} result={calculation.result} dark={dark} actions={actions}/>;
}

export function ResolvedAdvancedVisualization({widget,result,dark,actions}:{widget:DashboardWidget;result:AnalysisResult;dark:boolean;actions?:ChartActions}){
  const locale=useLocale();
  const appearance=normalizeAppearance(widget.appearance),query=widget.query??defaultAnalysisQuery();
  const muted=appearance.foreground||(dark?'#AEBAD1':'#59687D');
  const metricRows=query.mode==='metrics';
  const visual=analysisVisual(query);
  if(!result.rows.length)return <div role="status" className="omni-chart-empty">{t('No results match the selected filters')}</div>;
  const chart=normalizeChartPresentation(appearance.chart);
  const metricColor=(index:number)=>query.metrics[index]?.color||(index===0?appearance.accent:undefined)||chartColor(index,dark,chart.palette);
  const rows:ChartRow[]=(metricRows?result.rows:result.rows.slice(0,query.maxRows)).map((row,index)=>({
    ...row,filters:analysisRowFilters(query,row.key),...(metricRows?{color:metricColor(index)}:{}),
  }));
  const format=(value:number|null,column:number,row:number)=>formattedValue(value,appearance,
    metricRows?(query.metrics[row]?.aggregation??'count'):(result.columns[column]?.aggregation??'count'),locale);
  const operations=metricRows?query.metrics.map(metric=>metric.aggregation):result.columns.map(column=>column.aggregation);
  const fields=query.metrics.map(metric=>metric.field);
  const mixed=new Set(operations).size>1;
  const stacked=visual==='stacked'||visual==='stackedPercent';
  const grouped=visual==='grouped'||visual==='groupedVertical';
  const vertical=visual==='vertical'||visual==='groupedVertical';
  const validStack=stacked&&canStackMetrics(operations,fields,result.overlap)
    &&stackChartValues(rows.map(row=>row.values),visual==='stackedPercent')!==null;
  const series=result.columns.map((column,index)=>({label:column.label,
    color:query.mode==='grouped'?metricColor(index):appearance.accent||chartColor(index,dark,chart.palette)}));
  const footer=<div className="omni-chart-analysis__note" style={{color:muted}}>
    {t('{count} records', { count: result.recordCount.toLocaleString(locale) })}
    {result.rows.length > rows.length && ' · ' + t('{shown} of {total} results', { shown: rows.length, total: result.rows.length })}
    {result.overlap&&<div>{t('A record can belong to multiple categories.')}</div>}
  </div>;
  if(visual==='kpis'){
    return <div className="omni-chart-analysis">
      <div className="omni-chart-analysis__cards">
        {rows.map((row,index)=><ChartMetricInspection key={row.key} label={row.label}
          values={[{value:formattedValue(row.values[0],{...appearance,compact:false},operations[index]??'count',locale)}]}
          style={{minWidth:0,textAlign:appearance.alignment}}>
          <div className="omni-chart-analysis__label" style={{color:muted}}>{row.label}</div>
          <strong className="omni-chart-metric__value" data-missing={row.values[0]===null}
            style={{fontSize:'min('+appearance.valueSize+'px, 15cqi)',color:query.metrics[index]?.color||appearance.accent||appearance.foreground||undefined}}>
            {format(row.values[0],0,index)}
          </strong>
        </ChartMetricInspection>)}
      </div>{footer}
    </div>;
  }
  const countedUnits=operations.every(operation=>operation==='count'||operation==='distinct');
  const independent=result.columns.length>1&&!validStack&&(mixed||!grouped||(!countedUnits&&new Set(fields).size>1));
  const renderBars=(chartRows:ChartRow[],chartSeries:ChartSeries[],chartFormat:ChartFormat,wholeValues:boolean)=>{
    const props={rows:chartRows,series:chartSeries,format:chartFormat,dark,actions,presentation:chart,showLegend:appearance.showLegend};
    return vertical?<ColumnChart {...props} wholeValues={wholeValues}/>
      :<HorizontalChart {...props} muted={muted}/>;
  };
  const splitMetrics=metricRows&&mixed;
  return <div className="omni-chart-analysis">
    {splitMetrics||independent?<div className="omni-chart-analysis__scales">
      <div className="omni-chart-analysis__note">{stacked?t('These metrics use independent scales because they cannot be stacked.'):t('Independent scales')}</div>
      <div className="omni-chart-analysis__panels">
        {splitMetrics?rows.map((row,index)=><section key={row.key} aria-label={row.label}>
          <strong className="omni-chart-analysis__label">{row.label}</strong>
          {renderBars([{...row,label:t('Value')}],series,value=>format(value,0,index),['count','distinct'].includes(operations[index]))}
        </section>):series.map((item,column)=><section key={column} aria-label={item.label}>
          <strong className="omni-chart-analysis__label">{item.label}</strong>
          {renderBars(rows.map(row=>({...row,values:[row.values[column]]})),[item],(value,_column,row)=>format(value,column,row),
            ['count','distinct'].includes(operations[column]))}
        </section>)}
      </div>
    </div>:validStack?<StackedChart rows={rows} series={series} format={format} dark={dark}
      percent={visual==='stackedPercent'} showLegend={appearance.showLegend} actions={actions}/>
      :renderBars(rows,series,format,countedUnits)}
    {footer}
  </div>;
}
