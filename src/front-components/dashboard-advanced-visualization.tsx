import { chartColor } from '../lib/dashboard-theme.ts';
import { t, useLocale } from 'twenty-sdk/front-component';
import { useMemo } from 'react';
import { analysisRowFilters, type ChartActions } from '../lib/dashboard-exploration.ts';
import { ColumnChart, HorizontalChart, StackedChart, type ChartFormat, type ChartRow, type ChartSeries } from './dashboard-chart-primitives.tsx';
import { ChartMetricInspection, metricFontSize } from './dashboard-chart-inspection.tsx';
import { WidgetPager, useWidgetPage } from './dashboard-widget-page.tsx';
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
  const {pagination,visibility}=appearance;
  const muted=appearance.foreground||(dark?'#AEBAD1':'#59687D');
  const metricRows=query.mode==='metrics';
  const legacy=pagination===undefined;
  const visual=analysisVisual(query);
  const chart=normalizeChartPresentation(appearance.chart);
  const metricColor=(index:number)=>query.metrics[index]?.color||(index===0?appearance.accent:undefined)||chartColor(index,dark,chart.palette, chart.customColors);
  const metricOperation=(index:number)=>query.metrics[index]?.aggregation??'count';
  const columns=result.columns.map((column,sourceIndex)=>({...column,sourceIndex}))
    .filter(column=>query.mode!=='grouped'||query.metrics[column.sourceIndex]?.visible!==false);
  const sourceRows=legacy&&!metricRows?result.rows.slice(0,query.maxRows):result.rows;
  const unpagedRows=sourceRows.flatMap((row,sourceIndex)=>{
    if(metricRows&&query.metrics[sourceIndex]?.visible===false)return [];
    return [{
      ...row,sourceIndex,filters:analysisRowFilters(query,row.key),
      values:metricRows?row.values:columns.map(column=>row.values[column.sourceIndex]),
      ...(metricRows?{color:metricColor(sourceIndex)}:{}),
    }];
  });
  const {page,pageCount,first,visibleRows:rows,setPage}=useWidgetPage(unpagedRows,null,pagination);
  if(!result.rows.length)return <div role="status" className="omni-chart-empty">{t('No results match the selected filters')}</div>;
  const format=(value:number|null,column:number,row:number)=>formattedValue(value,appearance,
    metricRows?metricOperation(rows[row]?.sourceIndex):columns[column]?.aggregation??'count',locale);
  const operations=metricRows?unpagedRows.map(row=>metricOperation(row.sourceIndex)):columns.map(column=>column.aggregation);
  const fields=(metricRows?unpagedRows:columns).map(item=>query.metrics[item.sourceIndex]?.field??'');
  const mixed=new Set(operations).size>1;
  const stacked=visual==='stacked'||visual==='stackedPercent';
  const grouped=visual==='grouped'||visual==='groupedVertical';
  const vertical=visual==='vertical'||visual==='groupedVertical';
  const validStack=stacked&&canStackMetrics(operations,fields,result.overlap)
    &&stackChartValues(unpagedRows.map(row=>row.values),visual==='stackedPercent')!==null;
  const series=columns.map(({label,sourceIndex})=>({label,
    color:query.mode==='grouped'?metricColor(sourceIndex):appearance.accent||chartColor(sourceIndex,dark,chart.palette, chart.customColors)}));
  const showRecordCount=visibility?.recordCount!==false;
  const showLegacyRange=legacy&&visibility?.pagerRange!==false&&result.rows.length>sourceRows.length;
  const showOverlap=visibility?.overlapNote!==false&&result.overlap;
  const showLabels=visibility?.categoryLabels!==false;
  const footer=(showRecordCount||showLegacyRange||showOverlap)&&<div className="omni-chart-analysis__note" style={{color:muted}}>
    {showRecordCount&&t('{count} records', { count: result.recordCount.toLocaleString(locale) })}
    {showRecordCount&&showLegacyRange&&' · '}
    {showLegacyRange&&t('{shown} of {total} results', { shown: sourceRows.length, total: result.rows.length })}
    {showOverlap&&<div>{t('A record can belong to multiple categories.')}</div>}
  </div>;
  if(!unpagedRows.length||!columns.length)return <div className="omni-chart-analysis">{footer}</div>;
  const pager=!legacy&&<WidgetPager page={page} pageCount={pageCount} first={first} shown={rows.length}
    total={unpagedRows.length} setPage={setPage} dark={dark} showRange={visibility?.pagerRange}/>;
  if(visual==='kpis'){
    const showValues=visibility?.summary!==false&&chart.values;
    const labels=rows.map(row=>formattedValue(row.values[0],appearance,metricOperation(row.sourceIndex),locale));
    const fontSize=metricFontSize(appearance.valueSize,labels.reduce((a,b)=>a.length>b.length?a:b,''));
    return <div className="omni-chart-analysis">
      {(showLabels||showValues)&&<div className="omni-chart-analysis__cards">
        {rows.map((row,index)=><ChartMetricInspection key={row.key} label={row.label}
          values={visibility?.summary===false?[]:[{value:formattedValue(row.values[0],{...appearance,compact:false},metricOperation(row.sourceIndex),locale)}]}
          showTooltip={visibility?.tooltips!==false&&visibility?.summary!==false}
          style={{minWidth:0,textAlign:appearance.alignment}}>
          {showLabels&&<div className="omni-chart-analysis__label" style={{color:muted}}>{row.label}</div>}
          {showValues&&<strong className="omni-chart-metric__value" data-missing={row.values[0]===null}
            style={{fontSize,color:query.metrics[row.sourceIndex]?.color||appearance.accent||appearance.foreground||undefined}}>
            {labels[index]}
          </strong>}
        </ChartMetricInspection>)}
      </div>}
      {pager}{footer}
    </div>;
  }
  const countedUnits=operations.every(operation=>operation==='count'||operation==='distinct');
  const independent=columns.length>1&&!validStack&&(mixed||!grouped||(!countedUnits&&new Set(fields).size>1));
  const chartProps={dark,actions,presentation:chart,showLegend:appearance.showLegend,visibility,pagination:legacy?undefined:null};
  const renderBars=(chartRows:ChartRow[],chartSeries:ChartSeries[],chartFormat:ChartFormat,wholeValues:boolean,scaleRows?:ChartRow[])=>{
    const props={...chartProps,rows:chartRows,series:chartSeries,format:chartFormat,scaleRows};
    return vertical?<ColumnChart {...props} wholeValues={wholeValues}/>
      :<HorizontalChart {...props} muted={muted}/>;
  };
  const splitMetrics=metricRows&&mixed;
  return <div className="omni-chart-analysis">
    {splitMetrics||independent?<div className="omni-chart-analysis__scales">
      {visibility?.chartNotes!==false&&<div className="omni-chart-analysis__note">{stacked?t('These metrics use independent scales because they cannot be stacked.'):t('Independent scales')}</div>}
      <div className="omni-chart-analysis__panels">
        {splitMetrics?rows.map((row,index)=><section key={row.key} aria-label={row.label}>
          {showLabels&&<strong className="omni-chart-analysis__label">{row.label}</strong>}
          {renderBars([{...row,label:t('Value')}],series,value=>format(value,0,index),['count','distinct'].includes(metricOperation(row.sourceIndex)))}
        </section>):series.map((item,column)=><section key={column} aria-label={item.label}>
          {showLabels&&<strong className="omni-chart-analysis__label">{item.label}</strong>}
          {renderBars(rows.map(row=>({...row,values:[row.values[column]]})),[item],(value,_column,row)=>format(value,column,row),
            ['count','distinct'].includes(operations[column]),legacy?undefined:unpagedRows.map(row=>({...row,values:[row.values[column]]})))}
        </section>)}
      </div>
    </div>:validStack?<StackedChart {...chartProps} rows={rows} series={series} format={format}
      percent={visual==='stackedPercent'} scaleRows={legacy?undefined:unpagedRows}/>
      :renderBars(rows,series,format,countedUnits,legacy?undefined:unpagedRows)}
    {pager}{footer}
  </div>;
}
