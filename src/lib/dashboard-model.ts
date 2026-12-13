import { t } from 'twenty-sdk/front-component';
import { color, defaultAnalysisQuery, normalizeAnalysisQuery, normalizeAppearance, safeDashboardUrl, type AnalysisQuery, type WidgetAppearance } from './dashboard-advanced-config.ts';
import { normalizeDashboardTheme, type DashboardTheme } from './dashboard-theme.ts';
import { NAVIGATION_ICONS, type NavigationIcon } from './navigation-icons.ts';
/**
 * Workspace dashboard definitions. Persisted as versioned JSON in the existing
 * supportDashboards object with legacy supportSettings read during migration.
 * Widget configuration persists field and object names. Data requests resolve
 * them against the current workspace catalog before reading values.
 */
export const DASHBOARD_PREFIX = 'omnichannel.dashboard.v2.';
export const MAX_WIDGETS = 36;
export const MAX_WIDGET_FILTERS = 5;
export const MAX_DASHBOARDS = 30;

export const SOURCES = {
  supportCases: {
    label: 'Conversations', singular: 'Conversation',
    dates: ['createdAt','firstMessageAt','lastMessageAt','resolvedAt','escalatedAt','followUpAt'],
    dimensions: ['channel','status','resolution','automation','technicalStatus','followUp','language','categoryId','caseTypeId','assignedTo','tags','customTags'],
    numeric: ['responseCount'],
    fields: ['id','subject','channel','status','resolution','automation','technicalStatus','followUp','language','category','caseType','assignedTo','responseCount','tags','customTags','createdAt','firstMessageAt','lastMessageAt','resolvedAt','escalatedAt','followUpAt'],
  },
  supportMessages: {
    label: 'Messages', singular: 'Message',
    dates: ['createdAt','occurredAt','sentAt','deliveredAt'],
    dimensions: ['direction','senderType','deliveryStatus','replyDecision','provider'],
    numeric: ['botConfidence'],
    fields: ['id','subject','direction','senderType','deliveryStatus','replyDecision','provider','botConfidence','createdAt','occurredAt','sentAt','deliveredAt'],
  },
  supportEvaluations: {
    label: 'Evaluations', singular: 'Evaluation',
    dates: ['createdAt','reviewedAt'],
    dimensions: ['verdict','targetScope','followupStatus','reviewer'],
    numeric: ['score'],
    fields: ['id','verdict','targetScope','followupStatus','reviewer','score','createdAt','reviewedAt'],
  },
  supportChannels: {
    label: 'Channels', singular: 'Channel',
    dates: ['createdAt','lastEventAt','lastErrorAt'],
    dimensions: ['channelType','status','health'],
    numeric: [],
    fields: ['id','name','code','channelType','status','health','createdAt','lastEventAt','lastErrorAt'],
  },
  supportFaqs: {
    label: 'FAQs', singular: 'FAQ',
    dates: ['createdAt','publishedAt','lastSyncedAt'],
    dimensions: ['status','language','categoryId','tags','customTags','scopeTags'],
    numeric: ['revision'],
    fields: ['id','question','status','language','category','revision','tags','customTags','scopeTags','createdAt','publishedAt','lastSyncedAt'],
  },
} as const;

type BuiltinSource = keyof typeof SOURCES;
export type Source = string;
export type WidgetKind = 'kpi'|'bar'|'donut'|'line'|'area'|'table'|'hour'|'shortcut'|'text'|'analysis'|'answers'|'links';
export const isDataWidget = (kind:WidgetKind) => kind!=='text'&&kind!=='shortcut'&&kind!=='links';
export type Aggregation = 'count'|'sum'|'avg'|'min'|'max'|'distinct'|'ratio';
export type PeriodKey = 'today'|'yesterday'|'7d'|'30d'|'90d'|'thisMonth'|'previousMonth'|'all'|'custom';
export type Period = { key: PeriodKey; start?: string; end?: string };
export type DashboardFilter = { field: string; operator: 'eq'|'neq'; value: string };
export type WidgetPosition = { x:number; y:number };
export type DashboardLink = {
  id:string; title:string; url:string; icon:NavigationIcon; color:string; showIcon:boolean;
};
export const DASHBOARD_LINK_TITLE_LENGTH=90;
export const DASHBOARD_LINK_URL_LENGTH=500;
export type DashboardWidget = {
  id: string; title: string; kind: WidgetKind; source: Source;
  aggregation: Aggregation; valueField: string; groupBy: string; dateField: string;
  filters: DashboardFilter[]; ratioField: string; ratioValue: string;
  width: number; height: number; compare: boolean;
  position?: WidgetPosition;
  periodOverride: Period|null; text: string; url: string;
  query?: AnalysisQuery; appearance?: WidgetAppearance;
  links?: DashboardLink[];
};
export type Dashboard = {
  id: string; title: string; description: string; icon: string; period: Period;
  widgets: DashboardWidget[]; isDefault: boolean; updatedAt: string;
  /** Retained for backups of dashboards created in 2.4. The workspace supplies the active theme. */
  theme?: DashboardTheme;
};
export type StoredDashboard = { settingId: string|null; dashboard: Dashboard; storage?: 'dedicated'|'legacy' };

const PERIODS: PeriodKey[] = ['today','yesterday','7d','30d','90d','thisMonth','previousMonth','all','custom'];
const KINDS: WidgetKind[] = ['kpi','bar','donut','line','area','table','hour','shortcut','text','analysis','answers','links'];
const AGGREGATIONS: Aggregation[] = ['count','sum','avg','min','max','distinct','ratio'];
const WIDTH_PRESETS = [3,4,6,8,12];
export const MIN_WIDGET_WIDTH = 3;
export const MIN_WIDGET_HEIGHT = 2;
export const MAX_WIDGET_HEIGHT = 12;
export const GRID_COLUMNS = 12;
export const MAX_LAYOUT_ROWS = MAX_WIDGETS * MAX_WIDGET_HEIGHT;
const initialHeight = (kind: WidgetKind) => kind === 'kpi' || kind === 'shortcut' ? 3 : !isDataWidget(kind) ? 4 : 6;
const safeHeight = (value: unknown, kind: WidgetKind) => typeof value === 'number' && Number.isFinite(value)
  ? Math.max(MIN_WIDGET_HEIGHT, Math.min(MAX_WIDGET_HEIGHT, Math.round(value))) : initialHeight(kind);
const safeText = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0,max) : '';
const object = (value:unknown): Record<string,unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string,unknown> : {};
const oneOf = <T extends string>(value:unknown, allowed: readonly T[], fallback:T):T =>
  typeof value==='string' && allowed.includes(value as T) ? value as T : fallback;
export const newId = ():string =>
  'd'+Date.now().toString(36)+Math.random().toString(36).slice(2,12);
export const makeDashboardLink = ():DashboardLink =>
  ({id:newId(),title:'',url:'',icon:'IconLink',color:'',showIcon:true});

export function dashboardLinkUrl(value:unknown):string {
  return typeof value==='string'&&value.trim().length<=DASHBOARD_LINK_URL_LENGTH
    ?safeDashboardUrl(value.trim()):'';
}

export function dashboardLinkListProblem(links:readonly DashboardLink[] = []):string|undefined {
  if(!links.length)return t('Add at least one link.');
  const invalid=links.findIndex(link=>!link.title.trim()||!dashboardLinkUrl(link.url));
  if(invalid>=0)return t('Enter a title and destination for link {number}. Use an HTTPS URL or an internal Twenty path.', { number: invalid + 1 });
}

function normalizeDashboardLinks(value:unknown):DashboardLink[] {
  if(!Array.isArray(value))return [];
  const ids=new Set<string>();
  const links:DashboardLink[]=[];
  for(const entry of value){
    const raw=object(entry);
    const title=safeText(raw.title,DASHBOARD_LINK_TITLE_LENGTH);
    if(!title)continue;
    const id=typeof raw.id==='string'&&/^[a-zA-Z0-9-]{4,70}$/.test(raw.id)&&!ids.has(raw.id)?raw.id:newId();
    ids.add(id);
    links.push({id,title,url:dashboardLinkUrl(raw.url),icon:NAVIGATION_ICONS.find(icon=>icon.id===raw.icon)?.id??'IconLink',
      color:color(raw.color),showIcon:raw.showIcon!==false});
  }
  return links;
}
export const isSource = (value:unknown):value is Source =>
  typeof value === 'string' && /^[a-z][a-zA-Z0-9]{0,63}$/.test(value) && !Object.hasOwn(Object.prototype, value);
export const isBuiltinSource = (value:unknown):value is BuiltinSource =>
  typeof value === 'string' && Object.hasOwn(SOURCES,value);
export const isDashboardField = (value:unknown):value is string =>
  typeof value === 'string' && value.split('.').length <= 2 && value.split('.').every(isSource);
export const fieldsFor = (source:Source, category:'dates'|'dimensions'|'numeric'|'fields'):readonly string[] =>
  isBuiltinSource(source) ? SOURCES[source][category] : [];
export const dateFor = (source:Source) => fieldsFor(source,'dates')[0] || 'createdAt';
export function periodFrom(value:unknown):Period {
  const raw=object(value);
  const key=oneOf(raw.key,PERIODS,'30d');
  const date=(v:unknown)=>typeof v==='string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : '';
  const start=date(raw.start),end=date(raw.end);
  return key==='custom' ? {key,start:start||undefined,end:end||undefined} : {key};
}
export function makeWidget(kind:WidgetKind='kpi',source:Source='supportCases',title?:string):DashboardWidget {
  return {id:newId(),title:title||(kind==='links'?t(WIDGET_LABELS.links):kind==='kpi'?t('New metric'):t('New chart')),kind,source,
    aggregation:'count',valueField:'',groupBy:fieldsFor(source,'dimensions')[0]||'',
    dateField:dateFor(source),filters:[],ratioField:'',ratioValue:'',width:kind==='kpi'?3:6,
    height:kind==='kpi'||kind==='shortcut'?2:!isDataWidget(kind)?3:5,compare:kind==='kpi'||kind==='line'||kind==='area',periodOverride:null,text:'',url:'',
    ...(kind==='analysis'?{query:defaultAnalysisQuery()}:{}),...(kind==='links'?{links:[makeDashboardLink()]}:{})};
}
export function normalizeWidget(value:unknown):DashboardWidget {
  const raw=object(value);
  const validSource=isSource(raw.source);
  const source:Source=validSource?raw.source as Source:'supportCases';
  const kind=oneOf(raw.kind,KINDS,'kpi');
  const aggregate=kind==='answers'?'count':oneOf(raw.aggregation,AGGREGATIONS,'count');
  const dimensions=fieldsFor(source,'dimensions');
  const field=(value:unknown,fallback='')=>validSource&&(value===''||isDashboardField(value))?value:fallback;
  const filters=Array.isArray(raw.filters)&&validSource?raw.filters.slice(0,MAX_WIDGET_FILTERS).map(object).filter(f=>isDashboardField(f.field) && (f.operator==='eq'||f.operator==='neq') && typeof f.value==='string' && f.value.length<=120)
    .map(f=>({field:String(f.field),operator:f.operator as 'eq'|'neq',value:String(f.value)})):[];
  const safeUrl=safeDashboardUrl(raw.url);
  const width=typeof raw.width==='number'&&Number.isInteger(raw.width)&&raw.width>=MIN_WIDGET_WIDTH&&raw.width<=GRID_COLUMNS
    ?raw.width:kind==='kpi'?3:6;
  const height=safeHeight(raw.height,kind);
  const position=readPosition(raw.position,width,height);
  return {
    id:typeof raw.id==='string' && /^[a-zA-Z0-9-]{4,70}$/.test(raw.id)?raw.id:newId(),
    title:safeText(raw.title,90)||t('Untitled'),kind,source,aggregation:aggregate,
    valueField:field(raw.valueField),
    groupBy:field(raw.groupBy,dimensions[0]??''),
    dateField:field(raw.dateField,isBuiltinSource(source)?dateFor(source):''),
    filters,ratioField:field(raw.ratioField),
    ratioValue:safeText(raw.ratioValue,120),
    width,height,...(position?{position}:{}),
    compare:kind!=='answers'&&raw.compare===true,periodOverride:raw.periodOverride?periodFrom(raw.periodOverride):null,
    text:safeText(raw.text,4000),url:safeUrl,
    ...(kind==='analysis'?{query:normalizeAnalysisQuery(raw.query)}:{}),
    ...(kind==='links'?{links:normalizeDashboardLinks(raw.links)}:{}),
    ...(raw.appearance?{appearance:normalizeAppearance(raw.appearance)}:{}),
  };
}
export function normalizeDashboard(value:unknown):Dashboard {
  const raw=object(value);
  if(!Array.isArray(raw.widgets))throw Error('DASHBOARD_INVALID_WIDGETS');
  if(raw.widgets.length>MAX_WIDGETS)throw Error('DASHBOARD_TOO_MANY_WIDGETS');
  const widgets=raw.widgets.map(normalizeWidget);
  if(new Set(widgets.map(w=>w.id)).size!==widgets.length)throw Error('DASHBOARD_DUPLICATE_WIDGETS');
  const theme=normalizeDashboardTheme(raw.theme);
  const dashboard:Dashboard={id:typeof raw.id==='string'&&/^[a-zA-Z0-9-]{4,70}$/.test(raw.id)?raw.id:newId(),
    title:safeText(raw.title,90)||t('New dashboard'),description:safeText(raw.description,240),
    icon:safeText(raw.icon,8)||'📊',period:periodFrom(raw.period),widgets,...(theme?{theme}:{}),
    isDefault:raw.isDefault===true,
    updatedAt:typeof raw.updatedAt==='string'&&!Number.isNaN(Date.parse(raw.updatedAt))?raw.updatedAt:new Date().toISOString()};
  return widgets.some(widget=>widget.position)?layoutDashboard(dashboard):dashboard;
}

function readPosition(value:unknown,width:number,height:number):WidgetPosition|undefined {
  const {x,y}=object(value);
  if(typeof x!=='number'||typeof y!=='number'||!Number.isFinite(x)||!Number.isFinite(y))return undefined;
  return {x:Math.min(GRID_COLUMNS-width,Math.max(0,Math.round(x))),y:Math.min(MAX_LAYOUT_ROWS-height,Math.max(0,Math.round(y)))};
}

type Rectangle=WidgetPosition&{width:number;height:number};
export const overlaps=(a:Rectangle,b:Rectangle)=>
  a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
const atPosition=(widget:DashboardWidget,position:WidgetPosition):DashboardWidget=>
  widget.position?.x===position.x&&widget.position?.y===position.y?widget:{...widget,position};

export function layoutWidgetRows(widgets:readonly DashboardWidget[],group?:(kind:WidgetKind)=>string):DashboardWidget[]{
  let x=0,y=0,rowHeight=0;
  return widgets.map((widget,index)=>{
    if(x+widget.width>GRID_COLUMNS||(index>0&&group&&group(widget.kind)!==group(widgets[index-1].kind))){
      x=0;y+=rowHeight;rowHeight=0;
    }
    const placed=atPosition(widget,{x,y});
    x+=widget.width;rowHeight=Math.max(rowHeight,widget.height);
    return placed;
  });
}

/** Preserve valid explicit coordinates. The moved widget is reserved first,
 * then non-conflicting neighbours; collisions are placed below their original
 * position when possible. A bounded fallback reflows even pathological layouts.
 * Widget order/IDs/query configuration are not changed. */
export function layoutDashboard(dashboard:Dashboard,priorityId?:string):Dashboard{
  const {widgets}=dashboard;
  let positioned:DashboardWidget[];
  if(!widgets.some(widget=>widget.position)){
    positioned=layoutWidgetRows(widgets);
  }else{
    const occupied:Rectangle[]=[];
    const positions=new Map<string,WidgetPosition>();
    const deferred:DashboardWidget[]=[];
    const priority=widgets.find(widget=>widget.id===priorityId);
    const order=priority?[priority,...widgets.filter(widget=>widget.id!==priorityId)]:widgets;
    function fits(widget:DashboardWidget,position:WidgetPosition):boolean{
      return !occupied.some(other=>overlaps({...position,width:widget.width,height:widget.height},other));
    }
    function reserve(widget:DashboardWidget,position:WidgetPosition){
      positions.set(widget.id,position);
      occupied.push({...position,width:widget.width,height:widget.height});
    }
    for(const widget of order){
      const position=readPosition(widget.position,widget.width,widget.height);
      if(position&&fits(widget,position))reserve(widget,position);
      else deferred.push(widget);
    }
    function findFree(widget:DashboardWidget):WidgetPosition|undefined{
      const preferred=readPosition(widget.position,widget.width,widget.height);
      const maxY=MAX_LAYOUT_ROWS-widget.height,maxX=GRID_COLUMNS-widget.width;
      if(preferred){
        for(let y=preferred.y;y<=maxY;y++){
          const next={x:preferred.x,y};
          if(fits(widget,next))return next;
        }
      }
      for(let y=0;y<=maxY;y++)for(let x=0;x<=maxX;x++){
        if(fits(widget,{x,y}))return {x,y};
      }
      return undefined;
    }
    for(const widget of deferred){
      const next=findFree(widget);
      if(!next)return {...dashboard,widgets:layoutWidgetRows(widgets)};
      reserve(widget,next);
    }
    positioned=widgets.map(widget=>atPosition(widget,positions.get(widget.id)!));
  }
  return positioned.every((widget,index)=>widget===widgets[index])?dashboard:{...dashboard,widgets:positioned};
}

export function moveDashboardWidgetTo(dashboard:Dashboard,widgetId:string,x:number,y:number):Dashboard{
  const widget=dashboard.widgets.find(entry=>entry.id===widgetId);
  if(!widget)return dashboard;
  const position=readPosition({x,y},widget.width,widget.height);
  if(!position)return dashboard;
  const base=layoutDashboard(dashboard);
  const current=base.widgets.find(entry=>entry.id===widgetId)!;
  const moved=atPosition(current,position);
  if(moved===current)return base;
  return layoutDashboard({...base,widgets:base.widgets.map(entry=>entry.id===widgetId?moved:entry)},widgetId);
}

export function resizePositionedWidget(dashboard:Dashboard,widgetId:string,width:number,height:number):Dashboard{
  if(!Number.isFinite(width)||!Number.isFinite(height)||!dashboard.widgets.some(widget=>widget.id===widgetId))return dashboard;
  const base=layoutDashboard(dashboard);
  const resized=resizeDashboardWidgetTo(base,widgetId,width,height);
  return resized===base?base:layoutDashboard(resized,widgetId);
}

export type DraftHistory={initial:Dashboard|null;present:Dashboard|null;past:Dashboard[];future:Dashboard[]};
const HISTORY_LIMIT=50;
export function createDraftHistory(dashboard:Dashboard|null):DraftHistory{
  const present=dashboard?layoutDashboard(dashboard):null;
  return {initial:present,present,past:[],future:[]};
}
export function applyDraftChange(history:DraftHistory,update:(dashboard:Dashboard)=>Dashboard):DraftHistory{
  if(!history.present)return history;
  const next=layoutDashboard(update(history.present));
  if(next===history.present||JSON.stringify(next)===JSON.stringify(history.present))return history;
  return {...history,present:next,past:[...history.past,history.present].slice(-HISTORY_LIMIT),future:[]};
}
export function undoDraft(history:DraftHistory):DraftHistory{
  if(!history.present||!history.past.length)return history;
  return {...history,present:history.past[history.past.length-1],past:history.past.slice(0,-1),future:[history.present,...history.future]};
}
export function redoDraft(history:DraftHistory):DraftHistory{
  if(!history.present||!history.future.length)return history;
  return {...history,present:history.future[0],past:[...history.past,history.present].slice(-HISTORY_LIMIT),future:history.future.slice(1)};
}

/** Reorder only the selected widget; never mutate persisted dashboard objects. */
export function moveDashboardWidget(dashboard:Dashboard,widgetId:string,targetId:string):Dashboard {
  if(widgetId===targetId)return dashboard;
  const from=dashboard.widgets.findIndex(widget=>widget.id===widgetId);
  const to=dashboard.widgets.findIndex(widget=>widget.id===targetId);
  if(from<0||to<0)return dashboard;
  const widgets=[...dashboard.widgets];
  const [moved]=widgets.splice(from,1);
  widgets.splice(to,0,moved);
  return {...dashboard,widgets};
}

export function resizeDashboardWidget(dashboard:Dashboard,widgetId:string,direction:-1|1):Dashboard {
  const widgets=dashboard.widgets.map(widget=>{
    if(widget.id!==widgetId)return widget;
    const next=direction>0?WIDTH_PRESETS.find(width=>width>widget.width)??GRID_COLUMNS
      :[...WIDTH_PRESETS].reverse().find(width=>width<widget.width)??MIN_WIDGET_WIDTH;
    return {...widget,width:next};
  });
  return {...dashboard,widgets};
}

/**
 * The resize gesture snaps to a twelve-column grid. Widget identities and all
 * query configuration stay unchanged, including when imported from beta v2.
 */
export function resizeDashboardWidgetTo(
  dashboard: Dashboard, widgetId: string, width: number, height: number,
): Dashboard {
  const widget = dashboard.widgets.find(entry => entry.id === widgetId);
  if (!widget) return dashboard;
  const next = sizeWidgetDraft(widget, width, height);
  if (next === widget) return dashboard;
  return {...dashboard, widgets:dashboard.widgets.map(entry => entry.id === widgetId ? next : entry)};
}

export function sizeWidgetDraft(widget: DashboardWidget, width: number, height: number): DashboardWidget {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return widget;
  const safeWidth = Math.max(MIN_WIDGET_WIDTH, Math.min(GRID_COLUMNS, Math.round(width)));
  const safeNextHeight = safeHeight(height, widget.kind);
  if (safeWidth === widget.width && safeNextHeight === widget.height) return widget;
  const position = readPosition(widget.position, safeWidth, safeNextHeight);
  return { ...widget, width: safeWidth, height: safeNextHeight, ...(position ? { position } : {}) };
}

export function createDashboard(title=t('New dashboard')):Dashboard {
  return {id:newId(),title,description:'',icon:'📊',period:{key:'30d'},widgets:[],isDefault:false,updatedAt:new Date().toISOString()};
}
export function defaultDashboard():Dashboard {
  const dashboard=createDashboard(t('Overview'));
  dashboard.description=t('Activity, automation and service quality across all channels.');
  dashboard.isDefault=true;
  const kpi=(title:string,source:Source,filters:DashboardFilter[]=[],ratioField='',ratioValue='')=>{
    const widget=makeWidget('kpi',source,title);
    widget.filters=filters; widget.ratioField=ratioField;widget.ratioValue=ratioValue;
    if(ratioField)widget.aggregation='ratio';
    return widget;
  };
  const chart=(kind:WidgetKind,source:Source,title:string,groupBy?:string):DashboardWidget=>{
    const w=makeWidget(kind,source,title);if(groupBy)w.groupBy=groupBy;
    return w;
  };
  dashboard.widgets=[
    kpi(t('Conversations'), 'supportCases'),
    kpi(t('Human assistance'), 'supportCases',[{field:'status',operator:'eq',value:'HUMAN_REQUIRED'}]),
    kpi(t('Automated'), 'supportCases',[],'status','AUTOMATED'),
    kpi(t('Technical errors'), 'supportCases',[{field:'technicalStatus',operator:'eq',value:'ERROR'}]),
    chart('line','supportCases',t('Conversation trends')),
    chart('donut','supportCases',t('Channel breakdown'),'channel'),
    chart('bar','supportCases',t('Conversation status'),'status'),
    chart('donut','supportEvaluations',t('Response quality'),'verdict'),
    chart('hour','supportMessages',t('Hourly activity')),
    chart('bar','supportCases',t('Conversation types'),'caseTypeId'),
  ];
  dashboard.widgets[4].width=8;
  dashboard.widgets[5].width=4;
  dashboard.widgets[6].width=6;
  dashboard.widgets[7].width=6;
  dashboard.widgets[8].width=6;
  dashboard.widgets[9].width=6;
  return dashboard;
}
export const WIDGET_LABELS:Record<WidgetKind,string>={
  kpi:'Metric',bar:'Bars',donut:'Donut',line:'Line',area:'Area',table:'Bars',hour:'Hourly activity',shortcut:'Shortcut',text:'Text',analysis:'Advanced analysis',
  answers:'Unique responses',links:'Link list',
};
export const PERIOD_LABELS:Record<PeriodKey,string>={
  today:'Today',yesterday:'Yesterday','7d':'Last 7 days','30d':'Last 30 days','90d':'Last 90 days',
  thisMonth:'This month',previousMonth:'Previous month',all:'All time',custom:'Custom range',
};
