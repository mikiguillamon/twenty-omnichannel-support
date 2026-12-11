import { t, useLocale } from 'twenty-sdk/front-component';
import { memo, useMemo } from 'react';
import { categoryFilter, type ChartActions } from '../lib/dashboard-exploration.ts';
import { arc, pie } from 'd3-shape';
import { DashboardIcon } from '../ui/dashboard-icon.tsx';
import { NavigationIconPreview } from '../ui/navigation-icon-picker.tsx';
import { DashboardTimeline } from './dashboard-timeline.tsx';
import { AnswerList, ColumnChart, HorizontalChart, HourHeatmap, chartColor, type ChartRow } from './dashboard-chart-primitives.tsx';
import { ChartInspectionTooltip, ChartMetricInspection, inspectionText, useChartInspection } from './dashboard-chart-inspection.tsx';
import { AdvancedVisualization, ResolvedAdvancedVisualization, formattedValue } from './dashboard-advanced-visualization.tsx';
import { color, normalizeAppearance, normalizeChartPresentation, safeDashboardUrl, type ChartPresentation } from '../lib/dashboard-advanced-config.ts';
import { summarize, formatMetric, metricDelta, type Dataset, type Summary } from '../lib/dashboard-analytics.ts';
import type { NativeDashboardResult } from '../lib/dashboard-native-analytics.ts';
import { dashboardLinkUrl, type DashboardWidget, type Period } from '../lib/dashboard-model.ts';

// D3 computes the geometry in the worker. React renders the SVG through Twenty.
type Props = {
  widget: DashboardWidget;
  period: Period;
  data?: Dataset;
  native?: NativeDashboardResult;
  actions?: ChartActions;
  sourceError?: string;
  dark: boolean;
};

function Empty({label}:{label:string}) {
  return <div role="status" className="omni-chart-empty"><span>{label}</span></div>;
}

function MetricChange({value,previous,format}:{value:number|null;previous:number|null;format:(value:number|null)=>string}){
  const delta=metricDelta(value,previous,useLocale());
  if(!delta)return <span className="omni-chart-change-note">{t('No comparison available')}</span>;
  const direction=delta.startsWith('-')?'fall':delta.startsWith('+')?'rise':undefined;
  return <div className="omni-chart-comparison" title={(t('Previous period:') + ' ')+format(previous)}>
    <span className="omni-chart-comparison__value">{direction&&<DashboardIcon name={direction}/>}<strong>{delta}</strong></span>
    <span>{t('vs. previous period')}</span>
  </div>;
}
function Donut({rows,dark,recordCount,accent,showLegend,format,actions,presentation}:{
  rows:ChartRow[];dark:boolean;recordCount:number|null;accent?:string;showLegend:boolean;
  format:(value:number|null)=>string;actions?:ChartActions;presentation:ChartPresentation;
}){
  const inspection=useChartInspection<string>();
  const ranked=rows.filter(row=>(row.values[0]??0)>0).sort((a,b)=>b.values[0]!-a.values[0]!);
  const primary=ranked.slice(0,5);
  const rest=rows.filter(row=>!primary.includes(row));
  const tail=ranked.slice(5).reduce((sum,row)=>sum+row.values[0]!,0);
  const compact = new Intl.NumberFormat(useLocale(), { notation: 'compact', maximumFractionDigits: 1 }).format;
  const total=primary.reduce((sum,row)=>sum+row.values[0]!,tail);
  const parts=tail>0?[...primary,{key:'others',label:t('Other'),values:[tail]}]:primary;
  const color=(index:number)=>index===0&&accent?accent:chartColor(index,dark,presentation.palette);
  if(!total||!Number.isFinite(total))return <HorizontalChart rows={rows} series={[{label:t('Value'),color:color(0)}]} format={format} dark={dark} actions={actions} presentation={presentation}/>;
  const segments=pie<ChartRow>().sort(null).value(row=>row.values[0]!).padAngle(parts.length>1?.035:0)(parts);
  const sector=arc<typeof segments[number]>().innerRadius(56).outerRadius(72).cornerRadius(4);
  const activeKey=inspection.active;
  const current=parts.find(row=>row.key===activeKey);
  const display=format(current?current.values[0]:recordCount??total);
  const label=current?.label??(recordCount===null?t('Sum'):t('Records'));
  const detailFor=(row:ChartRow,index:number)=>({label:row.label,values:[
    {value:format(row.values[0])+' · '+compact(100*row.values[0]!/total)+' %',color:color(index)},
  ]});
  return <div className="omni-chart-donut">
    <div className="omni-chart-donut__main">
      <div className="omni-chart-donut__figure">
        <svg viewBox="-80 -80 160 160" role={showLegend?'img':'group'}
          aria-label={(t('Distribution:') + ' ')+parts.map(row=>row.label+' '+format(row.values[0])).join(', ')}
          style={{width:'100%',height:'100%',display:'block'}}>
          {segments.map((segment,index)=>{
            const point=inspection.point(segment.data.key);
            return <path key={segment.data.key} d={sector(segment)??''} fill={color(index)}
              opacity={activeKey && activeKey!==segment.data.key ? .32 : 1} {...point}
              tabIndex={showLegend?undefined:0} role={showLegend?undefined:'button'}
              aria-label={showLegend?undefined:inspectionText(detailFor(segment.data,index))}
              aria-pressed={showLegend?undefined:inspection.pinned===segment.data.key}
              onKeyDown={event=>{
                if(point.onKeyDown(event))return;
                if(event.key==='Enter'||event.key===' '){event.preventDefault();point.onClick();}
              }}/>;
          })}
        </svg>
        <div className="omni-chart-donut__center">
          <strong title={display}>{display}</strong><span title={label}>{label}</span>
        </div>
      </div>
      {showLegend&&<div className="omni-chart-donut__legend">
        {parts.map((row,index)=>{
          const filters='filters' in row?row.filters:undefined;
          const amount=format(row.values[0]);
          const share=compact(100*row.values[0]!/total)+' %';
          return <div key={row.key} className="omni-chart-donut__key" data-highlight={current?.key===row.key?'true':'false'}>
            <button type="button" className="omni-chart-donut__inspect" {...inspection.point(row.key)}
              aria-pressed={inspection.pinned===row.key} aria-label={row.label+' · '+amount+' · '+share}>
              <span aria-hidden="true" className="omni-chart-swatch" style={{background:color(index)}}/>
              <span className="omni-chart-donut__label">{row.label}</span>
              <strong>{amount}</strong><span className="omni-chart-donut__share">{share}</span>
            </button>
            {actions&&filters?.length&&<button type="button" className="omni-chart-donut__filter" aria-label={(t('Filter by') + ' ')+row.label}
              title={(t('Filter by') + ' ')+row.label} onClick={()=>actions.filter(filters)}><DashboardIcon name="filter"/></button>}
          </div>;
        })}
      </div>}
      <ChartInspectionTooltip detail={current?detailFor(current,parts.indexOf(current)):undefined}/>
    </div>
    {!!rest.length&&<details className="omni-chart-donut__remainder">
      <summary>{t('More categories (')}{rest.length})</summary>
      <HorizontalChart rows={rest} series={[{label:t('Value'),color:color(1)}]} format={format} dark={dark} actions={actions} presentation={presentation}/>
    </details>}
  </div>;
}

// Moving or resizing a tile changes its wrapper. These are the widget inputs
// used by the chart and its aggregations; CSS handles the available plot width.
const chartInputs:readonly (keyof DashboardWidget)[]=[
  'id','kind','title','source','aggregation','valueField','groupBy','dateField','filters','ratioField','ratioValue',
  'compare','periodOverride','text','url','query','appearance','links',
];
function sameChartProps(previous:Props,next:Props):boolean{
  return previous.native===next.native&&previous.data===next.data&&previous.dark===next.dark&&previous.sourceError===next.sourceError
    &&previous.actions?.filter===next.actions?.filter
    &&previous.period.key===next.period.key&&previous.period.start===next.period.start&&previous.period.end===next.period.end
    &&(previous.widget===next.widget||chartInputs.every(key=>previous.widget[key]===next.widget[key]));
}
export const DashboardVisualization=memo(function DashboardVisualization({widget,period,data,native,sourceError,dark,actions}:Props) {
  useLocale();
  const appearance=normalizeAppearance(widget.appearance);
  const muted=appearance.foreground||(dark?'#AEBAD1':'#66758A');
  const url=safeDashboardUrl(widget.url);
  if(widget.kind==='text')return <p style={{fontSize:13,lineHeight:1.7,color:muted,textAlign:appearance.alignment,whiteSpace:'pre-wrap',margin:0}}>{widget.text||t('Add content to this block.')}</p>;
  if(widget.kind==='shortcut')return url
    ?<a href={url} target="_blank" rel="noopener noreferrer" style={{fontSize:13,fontWeight:600,color:appearance.accent||chartColor(0,dark),textDecoration:'underline',textUnderlineOffset:3}}>
      {appearance.linkLabel||t('Open configured link')}
    </a>:<Empty label={t('Set a URL for this shortcut')}/>;
  if(widget.kind==='links'){
    const links=(widget.links??[]).flatMap(link=>{
      const href=dashboardLinkUrl(link.url);
      return href&&link.title.trim()?[{...link,href}]:[];
    });
    if(!links.length)return <Empty label={t('Add a link with a title and destination')}/>;
    return <ul className="omni-dashboard__links" aria-label={t('Links')} style={{textAlign:appearance.alignment}}>
      {links.map(link=><li key={link.id}>
        <a href={link.href} target="_blank" rel="noopener noreferrer" style={{color:appearance.accent||chartColor(0,dark)}}>
          {link.showIcon&&<span className="omni-dashboard__link-icon" style={{color:color(link.color)||undefined}}>
            <NavigationIconPreview value={link.icon} size={18}/>
          </span>}
          <span>{link.title}</span>
        </a>
      </li>)}
    </ul>;
  }
  if(sourceError)return <div role="alert" style={{color:dark?'#F7A0A0':'#BA3E44',fontSize:12,lineHeight:1.6}}>{sourceError}</div>;
  if(native)return native.kind==='analysis'?<ResolvedAdvancedVisualization widget={widget} result={native.analysis} dark={dark} actions={actions}/>:<ResolvedVisualization widget={widget} period={period} summary={native.summary} dark={dark} actions={actions}/>;
  if(!data)return <div role="status" style={{display:'flex',flexDirection:'column',gap:12,paddingTop:9}}>
    <span className="omni-chart-sr">{t('Loading data')}</span>
    {[76,94,59].map((pct,i)=><div aria-hidden="true" key={i} style={{width:pct+'%',height:i===0?23:11,borderRadius:5,background:dark?'#354151':'#EBEFF5'}}/>)}
  </div>;
  if(!data.complete)return <div role="alert" style={{padding:'12px 0',fontSize:12,color:dark?'#E7BC74':'#97671C'}}>
    {data.total>3000?t('This query needs to read more than 3,000 records and has no supported native aggregation. Change the grouping or calculation.'):t('The query did not return all records. Try refreshing the data.')}
  </div>;
  if(widget.kind==='analysis')return <AdvancedVisualization widget={widget} data={data} period={period} dark={dark} actions={actions}/>;
  return <DatasetVisualization widget={widget} data={data} period={period} dark={dark} actions={actions}/>;
},sameChartProps);

function DatasetVisualization({widget,data,period,dark,actions}:{widget:DashboardWidget;data:Dataset;period:Period;dark:boolean;actions?:ChartActions}) {
  const summary=useMemo(()=>summarize(data,widget,period),[data,widget,period]);
  return <ResolvedVisualization widget={widget} period={period} summary={summary} dark={dark} actions={actions}/>;
}

function ResolvedVisualization({widget,period,summary,dark,actions}:{widget:DashboardWidget;period:Period;summary:Summary;dark:boolean;actions?:ChartActions}) {
  const locale=useLocale();
  if(widget.kind==='answers')return summary.points.length?<AnswerList answers={summary.points.map(point=>point.name)} dark={dark}/>
    :<Empty label={t('No responses match the selected filters')}/>;
  const appearance=normalizeAppearance(widget.appearance);
  const muted=appearance.foreground||(dark?'#AEBAD1':'#59687D');
  const chart=normalizeChartPresentation(appearance.chart);
  const format=(value:number|null)=>widget.appearance?formattedValue(value,appearance,widget.aggregation,locale):formatMetric(value,widget.aggregation,locale);
  const formatExact=(value:number|null)=>formattedValue(value,{...appearance,compact:false},widget.aggregation,locale);
  const showCompare=widget.compare&&widget.dateField&&(widget.periodOverride??period).key!=='all';
  const comparison=showCompare?<MetricChange value={summary.value} previous={summary.previous} format={format}/>:null;
  const number=<strong className="omni-chart-metric__value" data-missing={summary.value===null?'true':'false'}
    style={{fontSize:'min('+appearance.valueSize+'px, 15cqi)',color:(widget.kind==='kpi'&&appearance.accent)||appearance.foreground||undefined}}>
    {summary.value===null?t('No value'):format(summary.value)}
  </strong>;
  if(widget.kind==='kpi')return <div className="omni-chart-kpi" data-align={appearance.alignment} style={{textAlign:appearance.alignment}}>
    <ChartMetricInspection label={widget.title} values={[
      {value:formatExact(summary.value)},
      ...(showCompare&&summary.previous!==null?[{label:t('Previous period'),value:formatExact(summary.previous)}]:[]),
    ]}>{number}</ChartMetricInspection>
    {chart.target!==null&&summary.value!==null&&Number.isFinite(summary.value)&&summary.value>=0&&<div style={{display:'grid',gap:5}}>
      <div aria-hidden="true" style={{height:6,background:dark?'#303B4B':'#EFF2F6',borderRadius:3,overflow:'hidden'}}><div style={{height:'100%',width:Math.min(100,summary.value/chart.target*100)+'%',background:appearance.accent||chartColor(0,dark,chart.palette)}}/></div>
      <span style={{fontSize:11,color:muted}}>{t('Target:') + ' '}{formattedValue(chart.target,appearance,widget.aggregation,locale)}</span>
    </div>}
    {comparison}
  </div>;
  if(!summary.points.length)return <Empty label={t('No data for this period')}/>;
  const series=[{label:widget.aggregation==='count'?t('Records'):t('Value'),color:appearance.accent||chartColor(0,dark,chart.palette)}];
  const rows:ChartRow[]=summary.points.map((point,index)=>({key:String(index),label:point.name,values:[point.value],filters:categoryFilter(widget.groupBy,summary.groupValues?.[index])}));
  const groupingNote=summary.overlappingGroups&&<p style={{fontSize:11,color:muted,margin:'10px 0 0'}}>{t('A record can appear in multiple groups.')}</p>;
  const ranking=<HorizontalChart rows={rows} series={series} format={format} dark={dark} muted={muted} actions={actions} presentation={chart}/>;
  const wholeValues=widget.aggregation==='count'||widget.aggregation==='distinct';
  const validDonut=['count','sum'].includes(widget.aggregation)&&!summary.points.some(point=>point.value!==null&&point.value<0);
  const isDonut=widget.kind==='donut'&&validDonut&&!summary.overlappingGroups;
  return <div className="omni-chart-content">
    {isDonut?comparison:<div className="omni-chart-metric">{number}{comparison}</div>}
    {isDonut?<Donut rows={rows} dark={dark} accent={appearance.accent} showLegend={appearance.showLegend}
      recordCount={widget.aggregation==='count'?summary.value:null} format={format} actions={actions} presentation={chart}/>
      :widget.kind==='line'||widget.kind==='area'?<DashboardTimeline points={summary.points} previousPoints={summary.previousPoints} kind={widget.kind} dark={dark} title={widget.title} accent={appearance.accent} format={format} presentation={chart} wholeValues={wholeValues}/>
      :widget.kind==='hour'&&chart.hourStyle==='heatmap'?<HourHeatmap rows={rows} series={series} format={format} dark={dark} presentation={chart}/>
      :widget.kind==='hour'?<ColumnChart rows={rows} series={series} format={format} dark={dark} actions={actions} presentation={chart} wholeValues={wholeValues} hourly/>
      :ranking}
    {widget.kind==='donut'&&!isDonut&&<p className="omni-chart-analysis__note" style={{margin:0}}>
      {summary.overlappingGroups?t('The donut chart requires categories that do not overlap.'):t('The donut chart requires counts or sums with nonnegative values.')}
    </p>}
    {groupingNote}
  </div>;
}
