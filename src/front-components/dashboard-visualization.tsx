import { appearanceWithDashboardTheme, chartColor, type DashboardTheme } from '../lib/dashboard-theme.ts';
import { workspaceAccentStyles } from '../lib/workspace-appearance.ts';
import { t, useLocale } from 'twenty-sdk/front-component';
import { memo, useMemo } from 'react';
import { categoryFilter, type ChartActions } from '../lib/dashboard-exploration.ts';
import { arc, pie } from 'd3-shape';
import { DashboardIcon } from '../ui/dashboard-icon.tsx';
import { NavigationIconPreview } from '../ui/navigation-icon-picker.tsx';
import { DashboardTimeline } from './dashboard-timeline.tsx';
import { AnswerList, ColumnChart, HorizontalChart, HourHeatmap, type ChartRow } from './dashboard-chart-primitives.tsx';
import { ChartInspectionTooltip, ChartMetricInspection, inspectionText, metricFontSize, useChartInspection } from './dashboard-chart-inspection.tsx';
import { WidgetPager, useWidgetPage } from './dashboard-widget-page.tsx';
import { AdvancedVisualization, ResolvedAdvancedVisualization, formattedValue } from './dashboard-advanced-visualization.tsx';
import { color, normalizeAppearance, normalizeChartPresentation, safeDashboardUrl, type ChartPresentation, type WidgetAppearance } from '../lib/dashboard-advanced-config.ts';
import { summarize, formatMetric, metricDelta, type Dataset, type Summary } from '../lib/dashboard-analytics.ts';
import type { NativeDashboardResult } from '../lib/dashboard-native-analytics.ts';
import { dashboardLinkUrl, isDataWidget, type DashboardWidget, type Period } from '../lib/dashboard-model.ts';

// D3 computes the geometry in the worker. React renders the SVG through Twenty.
type Props = {
  widget: DashboardWidget;
  theme?: DashboardTheme;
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

function MetricChange({value,previous,format,showTooltip}:{value:number|null;previous:number|null;format:(value:number|null)=>string;showTooltip?:boolean}){
  const delta=metricDelta(value,previous,useLocale());
  if(!delta)return <span className="omni-chart-change-note">{t('No comparison available')}</span>;
  const direction=delta.startsWith('-')?'fall':delta.startsWith('+')?'rise':undefined;
  return <div className="omni-chart-comparison" title={showTooltip!==false?(t('Previous period:') + ' ')+format(previous):undefined}>
    <span className="omni-chart-comparison__value">{direction&&<DashboardIcon name={direction}/>}<strong>{delta}</strong></span>
    <span>{t('vs. previous period')}</span>
  </div>;
}
function Donut({rows,dark,recordCount,appearance,format,actions,presentation}:{
  rows:ChartRow[];dark:boolean;recordCount:number|null;appearance:WidgetAppearance;
  format:(value:number|null)=>string;actions?:ChartActions;presentation:ChartPresentation;
}){
  const {accent,showLegend,pagination,visibility}=appearance;
  const legacy=pagination===undefined;
  const positive=(row:ChartRow)=>(row.values[0]??0)>0;
  const ranked=(legacy?rows.filter(positive):[...rows]).sort((a,b)=>(b.values[0]??0)-(a.values[0]??0));
  const {page,pageCount,first,visibleRows,setPage}=useWidgetPage(ranked,5,pagination);
  const visibleKeys=new Set(visibleRows.map(row=>row.key));
  const rest=legacy?rows.filter(row=>!visibleKeys.has(row.key)):[];
  const tail=ranked.reduce((sum,row)=>!visibleKeys.has(row.key)?sum+(row.values[0]??0):sum,0);
  const total=ranked.reduce((sum,row)=>sum+(row.values[0]??0),0);
  const parts=visibleRows.filter(positive);
  const remainder={key:'others',label:t('Other'),values:[tail]};
  if(tail>0)parts.push(remainder);
  const indices=new Map(ranked.map((row,index)=>[row.key,index]));
  const categoryColor=(index:number)=>index===0&&accent?accent:chartColor(index,dark,presentation.palette, presentation.customColors);
  const rowColor=(row:ChartRow)=>row===remainder
    ?legacy?categoryColor(5):'var(--omni-muted)'
    :categoryColor(indices.get(row.key)??0);
  if(!total||!Number.isFinite(total))return <HorizontalChart rows={rows} series={[{label:t('Value'),color:categoryColor(0)}]}
    format={format} dark={dark} actions={actions} presentation={presentation} pagination={pagination} visibility={visibility}/>;
  return <div className="omni-chart-donut">
    <DonutPlot key={page} parts={parts} legend={legacy?parts:visibleRows} total={total} recordCount={recordCount}
      format={format} rowColor={rowColor} showLegend={showLegend} showValues={presentation.values} visibility={visibility} actions={actions}/>
    {!legacy&&<WidgetPager page={page} pageCount={pageCount} first={first} shown={visibleRows.length}
      total={ranked.length} setPage={setPage} dark={dark} showRange={visibility?.pagerRange}/>}
    {!!rest.length&&<details className="omni-chart-donut__remainder">
      <summary>{t('More categories (')}{rest.length})</summary>
      <HorizontalChart rows={rest} series={[{label:t('Value'),color:categoryColor(1)}]} format={format}
        dark={dark} actions={actions} presentation={presentation} visibility={visibility}/>
    </details>}
  </div>;
}

function DonutPlot({parts,legend,total,recordCount,format,rowColor,showLegend,showValues,visibility,actions}:{
  parts:ChartRow[];legend:ChartRow[];total:number;recordCount:number|null;format:(value:number|null)=>string;
  rowColor:(row:ChartRow)=>string;showLegend:boolean;showValues:boolean;visibility:WidgetAppearance['visibility'];actions?:ChartActions;
}){
  const inspection=useChartInspection<string>(visibility?.tooltips);
  const compact = new Intl.NumberFormat(useLocale(), { notation: 'compact', maximumFractionDigits: 1 }).format;
  const segments=pie<ChartRow>().sort(null).value(row=>row.values[0]!).padAngle(parts.length>1?.035:0)(parts);
  const sector=arc<typeof segments[number]>().innerRadius(56).outerRadius(72).cornerRadius(4);
  const activeKey=inspection.active;
  const current=legend.find(row=>row.key===activeKey)??parts.find(row=>row.key===activeKey);
  const summary=format(recordCount??total);
  const display=current?format(current.values[0]):summary;
  // Keep the ring stationary when inspecting a slice with fewer digits.
  const length=summary.length<=8?'short':summary.length<=12?'medium':'long';
  const label=current?.label??(recordCount===null?t('Sum'):t('Records'));
  const showCenterValue=current?showValues:visibility?.summary!==false;
  const showCenterLabel=current?visibility?.categoryLabels!==false
    :recordCount===null?visibility?.summary!==false:visibility?.recordCount!==false;
  const share=(row:ChartRow)=>compact(100*(row.values[0]??0)/total)+' %';
  const detailFor=(row:ChartRow)=>({label:row.label,values:[
    {value:visibility?.percentages===false?format(row.values[0]):format(row.values[0])+' · '+share(row),color:rowColor(row)},
  ]});
  // Keep the row budget independent of hover and exclude slices on other pages.
  const legendRows=showLegend?legend.length:0;
  return <div className="omni-chart-donut__space" style={{['--omni-donut-rows' as string]:legendRows}}>
    <div className="omni-chart-donut__main">
      <div className="omni-chart-donut__plot">
        <div className="omni-chart-donut__figure">
          <svg viewBox="-80 -80 160 160" role={showLegend?'img':'group'}
            aria-label={(t('Distribution:') + ' ')+parts.map(row=>row.label+' '+format(row.values[0])).join(', ')}
            style={{width:'100%',aspectRatio:1,display:'block'}}>
            {segments.map(segment=>{
              const point=inspection.point(segment.data.key);
              return <path key={segment.data.key} d={sector(segment)??''} fill={rowColor(segment.data)}
                opacity={current && activeKey!==segment.data.key ? .32 : 1} {...point}
                tabIndex={showLegend?undefined:0} role={showLegend?undefined:'button'}
                aria-label={showLegend?undefined:inspectionText(detailFor(segment.data))}
                aria-pressed={showLegend?undefined:inspection.pinned===segment.data.key}
                onKeyDown={event=>{
                  if(point.onKeyDown(event))return;
                  if(event.key==='Enter'||event.key===' '){event.preventDefault();point.onClick();}
                }}/>;
            })}
          </svg>
          <div className="omni-chart-donut__center" data-length={length}>
            {showCenterValue&&<strong style={{fontSize:metricFontSize(31,display)}} title={visibility?.tooltips===false?undefined:display}>{display}</strong>}
            {showCenterLabel&&<span title={visibility?.tooltips===false?undefined:label}>{label}</span>}
          </div>
        </div>
      </div>
      {showLegend&&<div className="omni-chart-donut__legend">
        {legend.map(row=>{
          const filters=row.filters;
          return <div key={row.key} className="omni-chart-donut__key" data-highlight={current?.key===row.key?'true':'false'}>
            <button type="button" className="omni-chart-donut__inspect" {...inspection.point(row.key)}
              aria-pressed={inspection.pinned===row.key} aria-label={inspectionText(detailFor(row))}>
              <span aria-hidden="true" className="omni-chart-swatch" style={{background:rowColor(row)}}/>
              {visibility?.categoryLabels!==false&&<span className="omni-chart-donut__label">{row.label}</span>}
              {(showValues||visibility?.percentages!==false)&&<span className="omni-chart-donut__values">
                {showValues&&<strong>{format(row.values[0])}</strong>}
                {visibility?.percentages!==false&&<span className="omni-chart-donut__share">{share(row)}</span>}
              </span>}
            </button>
            {actions&&filters?.length&&<button type="button" className="omni-chart-donut__filter" aria-label={(t('Filter by') + ' ')+row.label}
              title={(t('Filter by') + ' ')+row.label} onClick={()=>actions.filter(filters)}><DashboardIcon name="filter"/></button>}
          </div>;
        })}
      </div>}
      <ChartInspectionTooltip detail={current?detailFor(current):undefined} enabled={visibility?.tooltips}/>
    </div>
  </div>;
}

function DashboardLinks({links,dark,appearance}:{links:NonNullable<DashboardWidget['links']>;dark:boolean;appearance:WidgetAppearance}){
  const validLinks=links.flatMap(link=>{
    const href=dashboardLinkUrl(link.url);
    return href&&link.title.trim()?[{...link,href}]:[];
  });
  const {page,pageCount,first,visibleRows,setPage}=useWidgetPage(validLinks,null,appearance.pagination);
  if(!validLinks.length)return <Empty label={t('Add a link with a title and destination')}/>;
  return <>
    <ul className="omni-dashboard__links" aria-label={t('Links')} style={{textAlign:appearance.alignment}}>
      {visibleRows.map(link=><li key={link.id}>
        <a href={link.href} target="_blank" rel="noopener noreferrer" style={{color:appearance.accent||chartColor(0,dark)}}>
          {link.showIcon&&appearance.visibility?.linkIcons!==false&&<span className="omni-dashboard__link-icon" style={{color:color(link.color)||undefined}}>
            <NavigationIconPreview value={link.icon} size={18}/>
          </span>}
          <span>{link.title}</span>
        </a>
      </li>)}
    </ul>
    <WidgetPager page={page} pageCount={pageCount} first={first} shown={visibleRows.length} total={validLinks.length}
      setPage={setPage} dark={dark} showRange={appearance.visibility?.pagerRange}/>
  </>;
}

// Moving or resizing a tile changes its wrapper. These are the widget inputs
// used by the chart and its aggregations; CSS handles the available plot width.
const chartInputs:readonly (keyof DashboardWidget)[]=[
  'id','kind','title','source','aggregation','valueField','groupBy','dateField','filters','ratioField','ratioValue',
  'compare','periodOverride','text','url','query','appearance','links',
];
function sameChartProps(previous:Props,next:Props):boolean{
  return previous.native===next.native&&previous.data===next.data&&previous.dark===next.dark&&previous.sourceError===next.sourceError
    &&previous.theme===next.theme&&previous.actions?.filter===next.actions?.filter
    &&previous.period.key===next.period.key&&previous.period.start===next.period.start&&previous.period.end===next.period.end
    &&(previous.widget===next.widget||chartInputs.every(key=>previous.widget[key]===next.widget[key]));
}
export const DashboardVisualization=memo(function DashboardVisualization({widget:original,theme,period,data,native,sourceError,dark,actions}:Props) {
  useLocale();
  const widget=useMemo(()=>{
    const appearance=appearanceWithDashboardTheme(original,theme);
    if(appearance?.accent && !original.appearance?.accent && appearance.accent===theme?.accent){
      const surface=color(appearance.background)||(dark?'#222B36':'#FFFFFF');
      const {dataAccent,ink}=workspaceAccentStyles(appearance.accent,surface);
      const accent=isDataWidget(original.kind)?dataAccent:ink;
      if(accent!==appearance.accent)return {...original,appearance:{...appearance,accent}};
    }
    return appearance===original.appearance?original:{...original,appearance};
  },[original,theme,dark]);
  const appearance=normalizeAppearance(widget.appearance);
  const muted=appearance.foreground||(dark?'#AEBAD1':'#66758A');
  const url=safeDashboardUrl(widget.url);
  if(appearance.visibility?.content===false&&['text','shortcut','links','answers'].includes(widget.kind))return null;
  if(widget.kind==='text')return <p style={{fontSize:13,lineHeight:1.7,color:muted,textAlign:appearance.alignment,whiteSpace:'pre-wrap',margin:0}}>{widget.text||t('Add content to this block.')}</p>;
  if(widget.kind==='shortcut')return url
    ?<a href={url} target="_blank" rel="noopener noreferrer" style={{fontSize:13,fontWeight:600,color:appearance.accent||chartColor(0,dark),textDecoration:'underline',textUnderlineOffset:3}}>
      {appearance.linkLabel||t('Open configured link')}
    </a>:<Empty label={t('Set a URL for this shortcut')}/>;
  if(widget.kind==='links')return <DashboardLinks links={widget.links??[]} dark={dark} appearance={appearance}/>;
  if(sourceError)return <div role="alert" style={{color:dark?'#F7A0A0':'#BA3E44',fontSize:12,lineHeight:1.6}}>{sourceError}</div>;
  if(native)return native.kind==='analysis'?<ResolvedAdvancedVisualization widget={widget} result={native.analysis} dark={dark} actions={actions}/>:<ResolvedVisualization widget={widget} period={period} summary={native.summary} legacyFormat={!original.appearance} dark={dark} actions={actions}/>;
  if(!data)return <div role="status" style={{display:'flex',flexDirection:'column',gap:12,paddingTop:9}}>
    <span className="omni-chart-sr">{t('Loading data')}</span>
    {[76,94,59].map((pct,i)=><div aria-hidden="true" key={i} style={{width:pct+'%',height:i===0?23:11,borderRadius:5,background:dark?'#354151':'#EBEFF5'}}/>)}
  </div>;
  if(!data.complete)return <div role="alert" style={{padding:'12px 0',fontSize:12,color:dark?'#E7BC74':'#97671C'}}>
    {data.total>3000?t('This query needs to read more than 3,000 records and has no supported native aggregation. Change the grouping or calculation.'):t('The query did not return all records. Try refreshing the data.')}
  </div>;
  if(widget.kind==='analysis')return <AdvancedVisualization widget={widget} data={data} period={period} dark={dark} actions={actions}/>;
  return <DatasetVisualization widget={widget} data={data} period={period} legacyFormat={!original.appearance} dark={dark} actions={actions}/>;
},sameChartProps);

function DatasetVisualization({widget,data,period,legacyFormat,dark,actions}:{widget:DashboardWidget;data:Dataset;period:Period;legacyFormat:boolean;dark:boolean;actions?:ChartActions}) {
  const summary=useMemo(()=>summarize(data,widget,period),[data,widget,period]);
  return <ResolvedVisualization widget={widget} period={period} summary={summary} legacyFormat={legacyFormat} dark={dark} actions={actions}/>;
}

function ResolvedVisualization({widget,period,summary,legacyFormat,dark,actions}:{widget:DashboardWidget;period:Period;summary:Summary;legacyFormat:boolean;dark:boolean;actions?:ChartActions}) {
  const locale=useLocale();
  const appearance=normalizeAppearance(widget.appearance);
  const {pagination,visibility}=appearance;
  if(widget.kind==='answers')return summary.points.length?<AnswerList answers={summary.points.map(point=>point.name)} dark={dark}
    pagination={pagination} visibility={visibility}/>
    :<Empty label={t('No responses match the selected filters')}/>;
  const muted=appearance.foreground||(dark?'#AEBAD1':'#59687D');
  const chart=normalizeChartPresentation(appearance.chart);
  const format=(value:number|null)=>!legacyFormat?formattedValue(value,appearance,widget.aggregation,locale):formatMetric(value,widget.aggregation,locale);
  const formatExact=(value:number|null)=>formattedValue(value,{...appearance,compact:false},widget.aggregation,locale);
  const showCompare=visibility?.comparison!==false&&widget.compare&&widget.dateField&&(widget.periodOverride??period).key!=='all';
  const comparison=showCompare?<MetricChange value={summary.value} previous={summary.previous} format={format} showTooltip={visibility?.tooltips}/>:null;
  const value=summary.value===null?t('No value'):format(summary.value);
  const number=visibility?.summary!==false&&<strong className="omni-chart-metric__value" data-missing={summary.value===null?'true':'false'}
    style={{fontSize:metricFontSize(appearance.valueSize,value),color:(widget.kind==='kpi'&&appearance.accent)||appearance.foreground||undefined}}>
    {value}
  </strong>;
  if(widget.kind==='kpi')return <div className="omni-chart-kpi" data-align={appearance.alignment} style={{textAlign:appearance.alignment}}>
    {number&&<ChartMetricInspection label={widget.title} showTooltip={visibility?.tooltips} values={[
      {value:formatExact(summary.value)},
      ...(showCompare&&summary.previous!==null?[{label:t('Previous period'),value:formatExact(summary.previous)}]:[]),
    ]}>{number}</ChartMetricInspection>}
    {visibility?.target!==false&&chart.target!==null&&summary.value!==null&&Number.isFinite(summary.value)&&summary.value>=0&&<div style={{display:'grid',gap:5}}>
      <div aria-hidden="true" style={{height:6,background:dark?'#303B4B':'#EFF2F6',borderRadius:3,overflow:'hidden'}}><div style={{height:'100%',width:Math.min(100,summary.value/chart.target*100)+'%',background:appearance.accent||chartColor(0,dark,chart.palette, chart.customColors)}}/></div>
      <span style={{fontSize:11,color:muted}}>{t('Target:') + ' '}{formattedValue(chart.target,appearance,widget.aggregation,locale)}</span>
    </div>}
    {comparison}
  </div>;
  if(!summary.points.length)return <Empty label={t('No data for this period')}/>;
  const series=[{label:widget.aggregation==='count'?t('Records'):t('Value'),color:appearance.accent||chartColor(0,dark,chart.palette, chart.customColors)}];
  const rows:ChartRow[]=summary.points.map((point,index)=>({key:String(index),label:point.name,values:[point.value],filters:categoryFilter(widget.groupBy,summary.groupValues?.[index])}));
  const groupingNote=visibility?.overlapNote!==false&&summary.overlappingGroups&&<p style={{fontSize:11,color:muted,margin:'10px 0 0'}}>{t('A record can appear in multiple groups.')}</p>;
  const chartProps={rows,series,format,dark,actions,presentation:chart,pagination,visibility,showLegend:appearance.showLegend};
  const wholeValues=widget.aggregation==='count'||widget.aggregation==='distinct';
  const validDonut=['count','sum'].includes(widget.aggregation)&&!summary.points.some(point=>point.value!==null&&point.value<0);
  const isDonut=widget.kind==='donut'&&validDonut&&!summary.overlappingGroups;
  return <div className="omni-chart-content">
    {isDonut?comparison:(number||comparison)&&<div className="omni-chart-metric">{number}{comparison}</div>}
    {isDonut?<Donut rows={rows} dark={dark} appearance={appearance}
      recordCount={widget.aggregation==='count'?summary.value:null} format={format} actions={actions} presentation={chart}/>
      :widget.kind==='line'||widget.kind==='area'?<DashboardTimeline points={summary.points} previousPoints={summary.previousPoints} kind={widget.kind}
        dark={dark} title={widget.title} accent={appearance.accent} format={format} presentation={chart} wholeValues={wholeValues}
        pagination={pagination} visibility={visibility} showLegend={appearance.showLegend}/>
      :widget.kind==='hour'&&chart.hourStyle==='heatmap'?<HourHeatmap {...chartProps}/>
      :widget.kind==='hour'?<ColumnChart {...chartProps} wholeValues={wholeValues} hourly/>
      :<HorizontalChart {...chartProps} muted={muted}/>}
    {visibility?.chartNotes!==false&&widget.kind==='donut'&&!isDonut&&<p className="omni-chart-analysis__note" style={{margin:0}}>
      {summary.overlappingGroups?t('The donut chart requires categories that do not overlap.'):t('The donut chart requires counts or sums with nonnegative values.')}
    </p>}
    {groupingNote}
  </div>;
}
