import { t } from 'twenty-sdk/front-component';
import { useState, type CSSProperties } from 'react';
import {
  ANALYSIS_AGGREGATIONS, MAX_ANALYSIS_DIMENSIONS, MAX_ANALYSIS_METRICS, MAX_WIDGET_PAGE_SIZE,
  analysisVisual, defaultAnalysisQuery, defaultWidgetPageSize, normalizeChartPresentation,
  type AnalysisQuery, type AnalysisMetric, type WidgetAppearance, type ChartPresentation, type WidgetVisibility,
} from '../lib/dashboard-advanced-config.ts';
import { chartColor, type DashboardTheme } from '../lib/dashboard-theme.ts';
import { DashboardPaletteEditor } from './workspace-color-fields.tsx';
import { isDataWidget, type WidgetKind } from '../lib/dashboard-model.ts';
import type { DashboardField } from '../lib/dashboard-metadata.ts';

const calculations:Record<AnalysisMetric['aggregation'],string>={count:'Count records',distinct:'Count unique values',sum:'Sum',avg:'Mean',min:'Minimum',max:'Maximum'};
type Styles={field:CSSProperties;btn:CSSProperties;muted:string};

function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label style={{ fontSize: 12, display: 'flex', alignItems: 'flex-start', gap: 7 }}>
    <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
    {label}
  </label>;
}

export function AnalysisEditor({query,fields,onChange,styles,appearance,dark}:{
  query:AnalysisQuery;fields:DashboardField[];onChange:(query:AnalysisQuery)=>void;styles:Styles;appearance:WidgetAppearance;dark:boolean;
}){
  const {field,btn,muted}=styles;
  const visual=analysisVisual(query);
  const chart=normalizeChartPresentation(appearance.chart);
  const patch=(value:Partial<AnalysisQuery>)=>onChange({...query,...value});
  const metricPatch=(index:number,value:Partial<AnalysisMetric>)=>patch({metrics:query.metrics.map((metric,i)=>i===index?{...metric,...value}:metric)});
  return <section aria-label={t('Advanced query')} style={{display:'grid',gap:12}}>
    <label style={{fontSize:12}}>{t('Analysis mode')}<select style={field} value={query.mode} onChange={event=>{
      const mode=event.target.value as AnalysisQuery['mode'];
      patch({mode,visual:analysisVisual({mode,visual})});
    }}>
      <option value="metrics">{t('Compare metrics or questions')}</option>
      <option value="grouped">{t('Group by multiple fields')}</option>
      <option value="distribution">{t('Distribution by field')}</option>
      <option value="union">{t('Combined unique responses')}</option>
    </select></label>
    <label style={{fontSize:12}}>{t('Visualization')}<select aria-label={t('Visualization')} style={field} value={visual} onChange={event=>patch({visual:event.target.value as AnalysisQuery['visual']})}>
      <option value="horizontal">{t('Horizontal bars')}</option><option value="vertical">{t('Columns')}</option>
      {query.mode==='grouped'&&<><option value="grouped">{t('Grouped bars · multiple series')}</option><option value="groupedVertical">{t('Grouped columns · multiple series')}</option><option value="stacked">{t('Stacked bars')}</option><option value="stackedPercent">{t('Stacked bars · 100%')}</option></>}
      {query.mode==='metrics'&&<option value="kpis">{t('Multiple KPIs')}</option>}
    </select></label>
    {(visual==='stacked'||visual==='stackedPercent')&&<p className="omni-dashboard__analysis-hint">{t('Use sums of different fields with nonnegative values and the same unit. 100% represents the sum of all series in each category.')}</p>}
    {(visual==='grouped'||visual==='groupedVertical')&&<p className="omni-dashboard__analysis-hint">{t('Use the same operation to share a scale. Totals, averages, and extremes must use the same field.')}</p>}
    {query.mode==='metrics'&&visual!=='kpis'&&query.metrics.length>1&&<p className="omni-dashboard__analysis-hint">{t('Metrics with the same operation share a scale. Choose fields with the same unit to compare them.')}</p>}
    {query.mode!=='metrics'&&<>
      <strong style={{fontSize:12}}>{query.mode==='grouped'?t('Dimensions'):t('Response fields')}</strong>
      {query.dimensions.map((key,index)=><div key={index} style={{display:'flex',gap:6}}>
        <select aria-label={(t('Field') + ' ')+(index+1)} style={field} value={key} onChange={event=>patch({dimensions:query.dimensions.map((item,i)=>i===index?event.target.value:item).filter(Boolean)})}>
          {!fields.some(item=>item.key===key)&&<option value={key}>{key}{' ' + t('· Unavailable')}</option>}
          {fields.filter(item=>item.key===key||!query.dimensions.includes(item.key)).map(item=><option key={item.key} value={item.key}>{item.label}</option>)}
        </select>
        <button type="button" style={btn} aria-label={(t('Delete field') + ' ')+(index+1)} onClick={()=>patch({dimensions:query.dimensions.filter((_,i)=>i!==index)})}>×</button>
      </div>)}
      {query.dimensions.length<MAX_ANALYSIS_DIMENSIONS&&<select aria-label={t('Add field')} style={field} value="" onChange={event=>event.target.value&&patch({dimensions:[...query.dimensions,event.target.value]})}>
        <option value="">{t('+ Add field')}</option>
        {fields.filter(item=>!query.dimensions.includes(item.key)).map(item=><option key={item.key} value={item.key}>{item.label}</option>)}
      </select>}
      <label style={{fontSize:12,display:'flex',gap:7}}><input type="checkbox" checked={query.includeEmpty} onChange={event=>patch({includeEmpty:event.target.checked})}/>{t('Include blank responses')}</label>
    </>}
    {(query.mode==='metrics'||query.mode==='grouped')&&<>
      <strong style={{fontSize:12}}>{t('Metrics')}</strong>
      <label style={{fontSize:12,display:'flex',alignItems:'flex-start',gap:7}}>
        <input type="checkbox" checked={query.showMetricOperation!==false}
          onChange={event=>patch({showMetricOperation:event.target.checked})}/>{t('Include the operation in automatic labels')}</label>
      {query.metrics.map((metric,index)=>{
        const options=metric.aggregation==='distinct'?fields:fields.filter(item=>item.kind==='number'||item.kind==='rating');
        const automatic=(index===0||visual==='kpis'?appearance.accent:'')||(visual==='kpis'?appearance.foreground:'')||chartColor(index,dark,chart.palette,chart.customColors);
        return <div key={index} className="omni-dashboard__analysis-metric">
          <div style={{display:'flex',gap:5}}>
            <select style={field} aria-label={(t('Operation') + ' ')+(index+1)} value={metric.aggregation} onChange={event=>metricPatch(index,{aggregation:event.target.value as AnalysisMetric['aggregation'],field:''})}>
              {ANALYSIS_AGGREGATIONS.map(operation=><option key={operation} value={operation}>{t(calculations[operation])}</option>)}
            </select>
            <button type="button" style={btn} aria-label={(t('Delete metric') + ' ')+(index+1)} onClick={()=>patch({metrics:query.metrics.filter((_,i)=>i!==index)})}>×</button>
          </div>
          {metric.aggregation!=='count'&&<select style={field} aria-label={(t('Metric field') + ' ')+(index+1)} value={metric.field} onChange={event=>metricPatch(index,{field:event.target.value})}>
            <option value="">{t('Select a field')}</option>
            {metric.field&&!options.some(item=>item.key===metric.field)&&<option value={metric.field}>{metric.field}{' ' + t('· Unavailable')}</option>}
            {options.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}
          </select>}
          <input style={field} aria-label={(t('Metric name') + ' ')+(index+1)} placeholder={t('Custom name')} value={metric.label} maxLength={90} onChange={event=>metricPatch(index,{label:event.target.value})}/>
          <Checkbox label={t('Show metric {number}', { number: index + 1 })} checked={metric.visible !== false}
            onChange={checked => metricPatch(index, { visible: checked ? undefined : false })} />
          <div style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}><label style={{display:'flex',alignItems:'center',gap:6,fontSize:12}}>{t('Metric color')}<input type="color" aria-label={(t('Metric color') + ' ')+(index+1)} value={metric.color||automatic} onChange={event=>metricPatch(index,{color:event.target.value})}/></label><button type="button" aria-label={(t('Automatic metric color') + ' ')+(index+1)} style={btn} disabled={!metric.color} onClick={()=>metricPatch(index,{color:undefined})}>{t('Automatic')}</button></div>
        </div>;
      })}
      <button style={btn} type="button" disabled={query.metrics.length>=MAX_ANALYSIS_METRICS} onClick={()=>patch({metrics:[...query.metrics,{field:'',aggregation:'avg',label:''}]})}>{t('+ Add metric')}</button>
    </>}
    {(query.mode==='distribution'||query.mode==='union')&&<>
      <label style={{fontSize:12}}>{t('Show')}<select style={field} value={query.distributionValue} onChange={event=>patch({distributionValue:event.target.value as AnalysisQuery['distributionValue']})}>
        <option value="count">{t('Record count')}</option><option value="percent">{t('% of records')}</option>
      </select></label>
      <p style={{fontSize:11,color:muted,margin:0}}>{query.mode==='union'?t('Matching values across fields count once per record. The comparison uses the original API values.'):t('Each question has its own distribution. Percentages use all filtered records as the denominator.')}</p>
    </>}
    {query.mode!=='metrics'&&appearance.pagination===undefined&&<label style={{fontSize:12}}>{t('Maximum categories')}<input type="number" style={field} min={1} max={100} value={query.maxRows} onChange={event=>patch({maxRows:Math.max(1,Math.min(100,Number(event.target.value)||1))})}/></label>}
  </section>;
}
export function AppearanceEditor({kind,query,appearance,onChange,styles,dark=false,theme}:{
  kind:WidgetKind;query?:AnalysisQuery;appearance:WidgetAppearance;onChange:(appearance:WidgetAppearance)=>void;
  styles:Styles;dark?:boolean;theme?:DashboardTheme;
}){
  const {field,btn}=styles;
  const [pageSizeInput,setPageSizeInput] = useState<string>();
  const patch=<K extends keyof WidgetAppearance>(key:K,value:WidgetAppearance[K])=>onChange({...appearance,[key]:value});
  const chart=normalizeChartPresentation(appearance.chart);
  const patchChart=<K extends keyof ChartPresentation>(key:K,value:ChartPresentation[K])=>patch('chart',normalizeChartPresentation({...chart,[key]:value}));
  const data = isDataWidget(kind);
  const metric = data && kind !== 'answers';
  const analysis = kind === 'analysis';
  const visual = analysis ? analysisVisual(query ?? defaultAnalysisQuery()) : undefined;
  const donut = kind === 'donut';
  const heatmap = kind === 'hour' && chart.hourStyle === 'heatmap';
  const timeline = kind === 'line' || kind === 'area';
  const ranking = kind === 'bar' || kind === 'table';
  const bars = ranking || visual === 'horizontal' || visual === 'grouped';
  const axis = ranking || timeline || (kind === 'hour' && !heatmap) || (analysis && visual !== 'kpis');
  const scaleBounds = axis && visual !== 'stackedPercent';
  const target = kind === 'kpi' || scaleBounds;
  const legend = donut || timeline || heatmap || visual === 'grouped' || visual === 'groupedVertical'
    || visual === 'stacked' || visual === 'stackedPercent';
  const values = ranking || donut || heatmap || analysis;
  const valueSize=kind==='kpi'||kind==='bar'||kind==='table'||kind==='line'||kind==='area'||kind==='hour'||visual==='kpis';

  const visibilityOptions: [keyof WidgetVisibility, string, boolean][] = [
    ['subtitle', t('Show subtitle'), true],
    ['content', t('Show content'), !data || kind === 'answers'],
    ['summary', t('Show summary value'), (metric && !analysis) || visual === 'kpis'],
    ['categoryLabels', t('Show category labels'), metric && kind !== 'kpi'],
    ['valueAxis', t('Show value axis'), axis],
    ['recordCount', donut ? t('Show record count label') : t('Show record count'), donut || analysis],
    ['overlapNote', t('Show overlap note'), donut || ranking || analysis],
    ['chartNotes', t('Show chart notes'), donut || analysis],
    ['comparison', t('Show comparison'), metric && !analysis],
    ['target', t('Show target'), target],
    ['percentages', t('Show percentages'), donut || visual === 'stackedPercent'],
    ['tooltips', t('Show tooltips'), metric],
    ['pagerRange', t('Show page range'), true],
    ['linkIcons', t('Show link icons'), kind === 'links'],
  ];

  const defaultPageSize = defaultWidgetPageSize(kind, query, chart);
  const paginated = appearance.pagination?.enabled ?? (defaultPageSize !== null);
  const pageSize = appearance.pagination?.size ?? defaultPageSize ?? 6;

  function setPageSize(size: number) {
    if (size !== pageSize) patch('pagination', { enabled: true, size });
  }

  return <section aria-label={t('Widget appearance')} style={{display:'grid',gap:11}}>
    <details open>
      <summary>{t('Visible elements')}</summary>
      <div style={{display:'grid',gap:8}}>
        <label style={{fontSize:12}}>{t('Subtitle')}<input style={field} value={appearance.subtitle} maxLength={240} onChange={event=>patch('subtitle',event.target.value)}/></label>
        <Checkbox label={t('Show title')} checked={appearance.showTitle} onChange={checked => patch('showTitle', checked)} />
        {visibilityOptions.filter(([, , applies]) => applies).map(([key, label]) =>
          <Checkbox key={key} label={label} checked={appearance.visibility?.[key] !== false}
            onChange={checked => patch('visibility', { ...appearance.visibility, [key]: checked })} />
        )}
        {legend && <Checkbox label={t('Show legend')} checked={appearance.showLegend} onChange={checked => patch('showLegend', checked)} />}
        {(axis || heatmap) && <Checkbox label={t('Show grid lines')} checked={chart.grid} onChange={checked => patchChart('grid', checked)} />}
        {values && <Checkbox label={t('Show values on chart')} checked={chart.values} onChange={checked => patchChart('values', checked)} />}
      </div>
    </details>
    <details open>
      <summary>{t('Pagination')}</summary>
      <div style={{display:'grid',gap:8}}>
        <Checkbox label={t('Enable pagination')} checked={paginated}
          onChange={enabled => patch('pagination', { enabled, size: pageSize })} />
        <label style={{fontSize:12}}>{t('Items per page')}
          <input type="number" style={field} min={1} max={MAX_WIDGET_PAGE_SIZE} step={1} disabled={!paginated}
            value={pageSizeInput ?? pageSize}
            onChange={event => {
              const value = event.target.value;
              setPageSizeInput(value);
              const size = Number(value);
              if (Number.isInteger(size) && size >= 1 && size <= MAX_WIDGET_PAGE_SIZE) setPageSize(size);
            }}
            onBlur={() => {
              const size = Number(pageSizeInput);
              if (pageSizeInput && Number.isFinite(size)) setPageSize(Math.max(1, Math.min(MAX_WIDGET_PAGE_SIZE, Math.round(size))));
              setPageSizeInput(undefined);
            }} />
        </label>
        {appearance.pagination && <div>
          <button type="button" style={btn} onClick={() => patch('pagination', undefined)}>{t('Use automatic pagination')}</button>
        </div>}
      </div>
    </details>
    {metric&&visual!=='kpis'&&<details open style={{display:'grid',gap:8}}>
      <summary style={{fontSize:13,fontWeight:600,cursor:'pointer',paddingBlock:5}}>{t('Visualization and scale')}</summary>
      <div style={{display:'grid',gap:9,marginTop:8}}>
        <DashboardPaletteEditor value={{palette:chart.palette,customColors:chart.customColors}}
          inherited={{palette:theme?.palette??'auto',customColors:theme?.customColors}} dark={dark} styles={{field,btn}}
          onChange={palette=>patch('chart',normalizeChartPresentation({...chart,...palette}))}/>
        {(scaleBounds||target)&&<div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>
          {([['minimum',t('Minimum (≤ 0)')],['maximum',t('Maximum (> 0)')],['target',t('Target (> 0)')]] as const).filter(([key])=>key==='target'?target:scaleBounds).map(([key,label])=><label key={key} style={{fontSize:12}}>{label}<input type="number" step="any" style={field} placeholder={t('Auto')} value={chart[key]??''} onChange={event=>patchChart(key,event.target.value===''?null:Number(event.target.value))}/></label>)}
        </div>}
        {bars&&<label style={{fontSize:12}}>{t('Bar style')}<select style={field} value={chart.barStyle} onChange={event=>patchChart('barStyle',event.target.value as ChartPresentation['barStyle'])}><option value="bar">{t('Bars')}</option><option value="lollipop">{t('Ranking · dots')}</option></select></label>}
        {kind==='hour'&&<label style={{fontSize:12}}>{t('Hourly activity')}<select style={field} value={chart.hourStyle} onChange={event=>patchChart('hourStyle',event.target.value as ChartPresentation['hourStyle'])}><option value="columns">{t('Columns')}</option><option value="heatmap">{t('Heatmap')}</option></select></label>}
      </div>
    </details>}
    <details><summary>{t('Colors and card')}</summary><div style={{display:'grid',gap:9}}>
    {([['background',t('Background')],['foreground',t('Text')],['accent',t('Primary color')],['borderColor',t('Border')]] as const).map(([key,label])=><label key={key} style={{fontSize:12}}>{label}
      <div style={{display:'flex',gap:5,alignItems:'center'}}>
        <input type="color" aria-label={label} value={appearance[key]||(key==='accent'?theme?.accent:undefined)||'#4359C9'} style={{width:44,minHeight:36,boxSizing:'border-box',padding:2}} onChange={event=>patch(key,event.target.value)}/>
        <span style={{fontSize:12,flex:1}}>{appearance[key]||t('Automatic')}</span>
        <button type="button" aria-label={(t('Reset') + ' ')+label} style={btn} disabled={!appearance[key]} onClick={()=>patch(key,'')}>{t('Reset')}</button>
      </div>
    </label>)}
    </div></details>
    <details><summary>{t('Typography and formatting')}</summary><div style={{display:'grid',gap:9}}>
    {([['titleSize',t('Title size'),10,28],['valueSize',t('Value size'),16,64],['padding',t('Spacing'),4,36],['radius',t('Border radius'),0,24],['decimals',t('Decimal places (-1 = auto)'),-1,6]] as const).filter(([key])=>(key!=='valueSize'||valueSize)&&(key!=='decimals'||metric)).map(([key,label,min,max])=><label key={key} style={{fontSize:12}}>{label}
      <input type="number" style={field} min={min} max={max} value={appearance[key]} onChange={event=>patch(key,Math.max(min,Math.min(max,Number(event.target.value)||0)))}/>
    </label>)}
    <label style={{fontSize:12}}>{t('Alignment')}<select style={field} value={appearance.alignment} onChange={event=>patch('alignment',event.target.value as WidgetAppearance['alignment'])}><option value="left">{t('Left')}</option><option value="center">{t('Center')}</option><option value="right">{t('Right')}</option></select></label>
    {([['prefix',t('Prefix'),20],['suffix',t('Suffix or unit'),20],['linkLabel',t('Link text'),90]] as const).filter(([key])=>key==='linkLabel'?kind==='shortcut':metric).map(([key,label,max])=><label key={key} style={{fontSize:12}}>{label}<input style={field} value={appearance[key]} maxLength={max} onChange={event=>patch(key,event.target.value)}/></label>)}
    {metric&&<Checkbox label={t('Abbreviate numbers')} checked={appearance.compact} onChange={checked => patch('compact', checked)} />}
    </div></details>
  </section>;
}
