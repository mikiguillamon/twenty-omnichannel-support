/** Bounded, JSON-safe configuration for the dashboard studio. No arbitrary CSS or query expressions. */
import type { WidgetKind } from './dashboard-model.ts';
export type AnalysisAggregation = 'count'|'distinct'|'sum'|'avg'|'min'|'max';
export type AnalysisMode = 'metrics'|'grouped'|'distribution'|'union';
export type AnalysisMetric = { field: string; aggregation: AnalysisAggregation; label: string; color?: string; visible?: false };
export type AnalysisQuery = {
  mode: AnalysisMode;
  metrics: AnalysisMetric[];
  dimensions: string[];
  visual: 'table'|'horizontal'|'vertical'|'grouped'|'groupedVertical'|'kpis'|'stacked'|'stackedPercent';
  includeEmpty: boolean;
  distributionValue: 'count'|'percent';
  showMetricOperation?: boolean;
  maxRows: number;
};
export const CHART_PALETTES = ['auto', 'ocean', 'forest', 'warm', 'mono', 'custom'] as const;
export const MAX_PALETTE_COLORS = 12;
export type ChartPalette = {
  palette: typeof CHART_PALETTES[number];
  customColors?: string[];
};
export type ChartPresentation = ChartPalette & {
  minimum:number|null; maximum:number|null; target:number|null;
  barStyle:'bar'|'lollipop'; hourStyle:'columns'|'heatmap';
  grid:boolean; values:boolean;
};
export type WidgetPagination = { enabled: boolean; size: number };
export const MAX_WIDGET_PAGE_SIZE = 100;
export const DEFAULT_WIDGET_PAGE_SIZE = 6;

const widgetVisibilityKeys = [
  'subtitle', 'content', 'summary', 'categoryLabels', 'valueAxis', 'recordCount', 'overlapNote',
  'chartNotes', 'comparison', 'target', 'percentages', 'tooltips', 'pagerRange', 'linkIcons',
] as const;
export type WidgetVisibility = Record<typeof widgetVisibilityKeys[number], boolean>;

export type WidgetAppearance = {
  subtitle:string; background:string; foreground:string; accent:string; borderColor:string;
  titleSize:number; valueSize:number; padding:number; radius:number;
  alignment:'left'|'center'|'right'; decimals:number; prefix:string; suffix:string;
  showTitle:boolean; showLegend:boolean; linkLabel:string; compact:boolean;
  chart?:ChartPresentation;
  pagination?: WidgetPagination;
  visibility?: Partial<WidgetVisibility>;
};
export const ANALYSIS_AGGREGATIONS = ['count','distinct','sum','avg','min','max'] as const;
export const MAX_ANALYSIS_METRICS=8;
export const MAX_ANALYSIS_DIMENSIONS=4;
const obj=(input:unknown):Record<string,unknown>=>input&&typeof input==='object'&&!Array.isArray(input)?input as Record<string,unknown>:{};
const str=(input:unknown,max:number)=>typeof input==='string'?input.slice(0,max):'';
const bounded=(input:unknown,min:number,max:number,fallback:number)=>typeof input==='number'&&Number.isFinite(input)?Math.max(min,Math.min(max,Math.round(input))):fallback;
const choose=<T extends string>(input:unknown,choices:readonly T[],fallback:T):T=>typeof input==='string'&&choices.includes(input as T)?input as T:fallback;
const fieldKey=(input:unknown):input is string=>typeof input==='string'&&input.split('.').length<=2&&input.split('.').every(part=>/^[a-z][a-zA-Z0-9]{0,63}$/.test(part)&&!Object.hasOwn(Object.prototype,part));
export const color=(value:unknown):string=>typeof value==='string'&&/^#[a-fA-F0-9]{6}$/.test(value)?value:'';
export function defaultAnalysisQuery():AnalysisQuery {
  return {mode:'metrics',metrics:[{field:'',aggregation:'count',label:''}],dimensions:[],visual:'horizontal',includeEmpty:false,distributionValue:'count',maxRows:20};
}
export function analysisVisual({mode,visual}:Pick<AnalysisQuery,'mode'|'visual'>):Exclude<AnalysisQuery['visual'],'table'> {
  if(visual==='table')return mode==='metrics'?'kpis':'horizontal';
  if(visual==='kpis'&&mode!=='metrics')return 'horizontal';
  if(mode!=='grouped'){
    if(visual==='groupedVertical')return 'vertical';
    if(visual==='grouped'||visual==='stacked'||visual==='stackedPercent')return 'horizontal';
  }
  return visual;
}
export function normalizeAnalysisQuery(input:unknown):AnalysisQuery {
  const raw=obj(input);
  const defaults=defaultAnalysisQuery();
  const metrics=Array.isArray(raw.metrics)?raw.metrics.slice(0,MAX_ANALYSIS_METRICS).map(item=>{
    const metric=obj(item);
    return {field:fieldKey(metric.field)?metric.field:'',aggregation:choose(metric.aggregation,ANALYSIS_AGGREGATIONS,'count'),label:str(metric.label,90).trim(),...(color(metric.color)?{color:color(metric.color)}:{}),
      ...(metric.visible===false?{visible:false as const}:{})};
  }):defaults.metrics;
  return {mode:choose(raw.mode,['metrics','grouped','distribution','union'],'metrics'),metrics,
    dimensions:Array.isArray(raw.dimensions)?[...new Set(raw.dimensions.filter(fieldKey))].slice(0,MAX_ANALYSIS_DIMENSIONS):[],
    visual:choose(raw.visual,['table','horizontal','vertical','grouped','groupedVertical','kpis','stacked','stackedPercent'],'horizontal'),includeEmpty:raw.includeEmpty===true,
    distributionValue:choose(raw.distributionValue,['count','percent'],'count'),maxRows:bounded(raw.maxRows,1,100,20),
    ...(raw.showMetricOperation===false?{showMetricOperation:false}:{})};
}
const finite=(value:unknown):number|null=>typeof value==='number'&&Number.isFinite(value)?value:null;
export function normalizeChartPalette(input: unknown): ChartPalette {
  const raw = obj(input);
  const customColors = Array.isArray(raw.customColors)
    ? raw.customColors.map(color).filter(Boolean).slice(0, MAX_PALETTE_COLORS)
    : [];
  const palette = choose(raw.palette, CHART_PALETTES, 'auto');
  return {
    palette: palette === 'custom' && customColors.length < 2 ? 'auto' : palette,
    ...(customColors.length >= 2 ? { customColors } : {}),
  };
}

export function normalizeChartPresentation(input:unknown):ChartPresentation{
  const raw=obj(input),min=finite(raw.minimum),max=finite(raw.maximum),target=finite(raw.target);
  return {...normalizeChartPalette(raw),
    minimum:min!==null&&min<=0?min:null,maximum:max!==null&&max>0?max:null,target:target!==null&&target>0?target:null,
    barStyle:choose(raw.barStyle,['bar','lollipop'],'bar'),hourStyle:choose(raw.hourStyle,['columns','heatmap'],'columns'),
    grid:raw.grid!==false,values:raw.values!==false};
}
/** Suggested page size in Studio. An absent configuration keeps the renderer's original behavior. */
export function defaultWidgetPageSize(
  kind: WidgetKind, query: AnalysisQuery = defaultAnalysisQuery(), chart?: ChartPresentation,
): number | null {
  if (kind === 'answers' || kind === 'bar' || kind === 'table' || kind === 'donut') return 5;
  if (kind === 'hour') return chart?.hourStyle === 'heatmap' ? null : 24;
  if (kind !== 'analysis') return null;

  const visual = analysisVisual(query);
  if (visual === 'kpis') return null;
  if (visual === 'stacked' || visual === 'stackedPercent') return 4;
  if (visual === 'vertical' || visual === 'groupedVertical') {
    return query.mode === 'grouped' && query.metrics.length > 3 ? 3 : 6;
  }
  return query.mode === 'grouped' && query.metrics.length > 1 ? 3 : 5;
}

export function normalizeWidgetVisibility(input: unknown): WidgetVisibility {
  const values = obj(input);
  return Object.fromEntries(widgetVisibilityKeys.map(key => [key, values[key] !== false])) as WidgetVisibility;
}

export function defaultAppearance():WidgetAppearance {
  return {subtitle:'',background:'',foreground:'',accent:'',borderColor:'',titleSize:13,valueSize:32,padding:16,radius:14,
    alignment:'left',decimals:-1,prefix:'',suffix:'',showTitle:true,showLegend:true,linkLabel:'',compact:false,chart:normalizeChartPresentation(undefined)};
}
export function normalizeAppearance(input:unknown):WidgetAppearance {
  const raw=obj(input);
  const pagination = obj(raw.pagination);
  const visibility = Object.fromEntries(
    Object.entries(normalizeWidgetVisibility(raw.visibility)).filter(([, visible]) => !visible),
  );
  return {subtitle:str(raw.subtitle,240),background:color(raw.background),foreground:color(raw.foreground),accent:color(raw.accent),borderColor:color(raw.borderColor),
    titleSize:bounded(raw.titleSize,10,28,13),valueSize:bounded(raw.valueSize,16,64,32),padding:bounded(raw.padding,4,36,16),radius:bounded(raw.radius,0,24,14),
    alignment:choose(raw.alignment,['left','center','right'],'left'),decimals:bounded(raw.decimals,-1,6,-1),prefix:str(raw.prefix,20),suffix:str(raw.suffix,20),
    showTitle:raw.showTitle!==false,showLegend:raw.showLegend!==false,linkLabel:str(raw.linkLabel,90),compact:raw.compact===true,
    ...(raw.chart?{chart:normalizeChartPresentation(raw.chart)}:{}),
    ...(typeof pagination.enabled==='boolean'?{pagination:{
      enabled: pagination.enabled, size: bounded(pagination.size, 1, MAX_WIDGET_PAGE_SIZE, DEFAULT_WIDGET_PAGE_SIZE),
    }}:{}),
    ...(Object.keys(visibility).length?{visibility}:{}),
  };
}
export function analysisFields(query:AnalysisQuery):string[] {
  const metricFields=query.mode==='metrics'||query.mode==='grouped'?query.metrics.filter(metric=>metric.aggregation!=='count').map(metric=>metric.field):[];
  return [...new Set([...(query.mode==='metrics'?[]:query.dimensions),...metricFields].filter(Boolean))];
}
export function safeDashboardUrl(input:unknown):string {
  const value=str(input,500).trim();
  if(!value||/[\\\s\u0000-\u001f]/.test(value))return '';
  if(/^\/(?!\/)[\w/#?=&%+.-]+$/.test(value)){
    // Reject encoded slash/backslash tricks and dot traversal in the path.
    const path=value.split(/[?#]/,1)[0];
    if(/%2f|%5c|%2e/i.test(path)||path.split('/').some(part=>part==='.'||part==='..'))return '';
    return value;
  }
  try{
    const url=new URL(value);
    return url.protocol==='https:'&&url.hostname&&!url.username&&!url.password?value:'';
  }catch{return '';}
}
