import { defaultAnalysisQuery, normalizeAnalysisQuery, normalizeAppearance, safeDashboardUrl, type AnalysisQuery, type WidgetAppearance } from './dashboard-advanced-config.ts';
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
    label: 'Conversaciones', singular: 'Conversación',
    dates: ['createdAt','firstMessageAt','lastMessageAt','resolvedAt','escalatedAt','followUpAt'],
    dimensions: ['channel','status','resolution','automation','technicalStatus','followUp','language','categoryId','caseTypeId','assignedTo','tags','customTags'],
    numeric: ['responseCount'],
    fields: ['id','subject','channel','status','resolution','automation','technicalStatus','followUp','language','category','caseType','assignedTo','responseCount','tags','customTags','createdAt','firstMessageAt','lastMessageAt','resolvedAt','escalatedAt','followUpAt'],
  },
  supportMessages: {
    label: 'Mensajes', singular: 'Mensaje',
    dates: ['createdAt','occurredAt','sentAt','deliveredAt'],
    dimensions: ['direction','senderType','deliveryStatus','replyDecision','provider'],
    numeric: ['botConfidence'],
    fields: ['id','subject','direction','senderType','deliveryStatus','replyDecision','provider','botConfidence','createdAt','occurredAt','sentAt','deliveredAt'],
  },
  supportEvaluations: {
    label: 'Evaluaciones', singular: 'Evaluación',
    dates: ['createdAt','reviewedAt'],
    dimensions: ['verdict','targetScope','followupStatus','reviewer'],
    numeric: ['score'],
    fields: ['id','verdict','targetScope','followupStatus','reviewer','score','createdAt','reviewedAt'],
  },
  supportChannels: {
    label: 'Canales', singular: 'Canal',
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
export type WidgetKind = 'kpi'|'bar'|'donut'|'line'|'area'|'table'|'hour'|'shortcut'|'text'|'analysis';
export type Aggregation = 'count'|'sum'|'avg'|'min'|'max'|'distinct'|'ratio';
export type PeriodKey = 'today'|'yesterday'|'7d'|'30d'|'90d'|'thisMonth'|'previousMonth'|'all'|'custom';
export type Period = { key: PeriodKey; start?: string; end?: string };
export type DashboardFilter = { field: string; operator: 'eq'|'neq'; value: string };
export type DashboardWidget = {
  id: string; title: string; kind: WidgetKind; source: Source;
  aggregation: Aggregation; valueField: string; groupBy: string; dateField: string;
  filters: DashboardFilter[]; ratioField: string; ratioValue: string;
  width: 3|4|6|8|12; height: number; compare: boolean;
  periodOverride: Period|null; text: string; url: string;
  query?: AnalysisQuery; appearance?: WidgetAppearance;
};
export type Dashboard = {
  id: string; title: string; description: string; icon: string; period: Period;
  widgets: DashboardWidget[]; isDefault: boolean; updatedAt: string;
};
export type StoredDashboard = { settingId: string|null; dashboard: Dashboard; storage?: 'dedicated'|'legacy' };

const PERIODS: PeriodKey[] = ['today','yesterday','7d','30d','90d','thisMonth','previousMonth','all','custom'];
const KINDS: WidgetKind[] = ['kpi','bar','donut','line','area','table','hour','shortcut','text','analysis'];
const AGGREGATIONS: Aggregation[] = ['count','sum','avg','min','max','distinct','ratio'];
const WIDTHS: DashboardWidget['width'][] = [3,4,6,8,12];
export const MIN_WIDGET_HEIGHT = 2;
export const MAX_WIDGET_HEIGHT = 12;
const initialHeight = (kind: WidgetKind) => kind === 'kpi' || kind === 'shortcut' ? 3 : kind === 'text' ? 4 : 6;
const safeHeight = (value: unknown, kind: WidgetKind) => typeof value === 'number' && Number.isFinite(value)
  ? Math.max(MIN_WIDGET_HEIGHT, Math.min(MAX_WIDGET_HEIGHT, Math.round(value))) : initialHeight(kind);
const safeText = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0,max) : '';
const object = (value:unknown): Record<string,unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string,unknown> : {};
const oneOf = <T extends string>(value:unknown, allowed: readonly T[], fallback:T):T =>
  typeof value==='string' && allowed.includes(value as T) ? value as T : fallback;
export const newId = ():string =>
  'd'+Date.now().toString(36)+Math.random().toString(36).slice(2,12);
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
  return {id:newId(),title:title||('Nuevo '+(kind==='kpi'?'indicador':'gráfico')),kind,source,
    aggregation:'count',valueField:'',groupBy:fieldsFor(source,'dimensions')[0]||'',
    dateField:dateFor(source),filters:[],ratioField:'',ratioValue:'',width:kind==='kpi'?3:6,
    height:initialHeight(kind),compare:kind==='kpi',periodOverride:null,text:'',url:'',...(kind==='analysis'?{query:defaultAnalysisQuery()}:{})};
}
export function normalizeWidget(value:unknown):DashboardWidget {
  const raw=object(value);
  const validSource=isSource(raw.source);
  const source:Source=validSource?raw.source as Source:'supportCases';
  const kind=oneOf(raw.kind,KINDS,'kpi');
  const aggregate=oneOf(raw.aggregation,AGGREGATIONS,'count');
  const dimensions=fieldsFor(source,'dimensions');
  const field=(value:unknown,fallback='')=>validSource&&(value===''||isDashboardField(value))?value:fallback;
  const filters=Array.isArray(raw.filters)&&validSource?raw.filters.slice(0,MAX_WIDGET_FILTERS).map(object).filter(f=>isDashboardField(f.field) && (f.operator==='eq'||f.operator==='neq') && typeof f.value==='string' && f.value.length<=120)
    .map(f=>({field:String(f.field),operator:f.operator as 'eq'|'neq',value:String(f.value)})):[];
  const safeUrl=safeDashboardUrl(raw.url);
  return {
    id:typeof raw.id==='string' && /^[a-zA-Z0-9-]{4,70}$/.test(raw.id)?raw.id:newId(),
    title:safeText(raw.title,90)||'Sin título',kind,source,aggregation:aggregate,
    valueField:field(raw.valueField),
    groupBy:field(raw.groupBy,dimensions[0]??''),
    dateField:field(raw.dateField,isBuiltinSource(source)?dateFor(source):''),
    filters,ratioField:field(raw.ratioField),
    ratioValue:safeText(raw.ratioValue,120),
    width:WIDTHS.includes(raw.width as DashboardWidget['width'])?raw.width as DashboardWidget['width']:kind==='kpi'?3:6,
    height:safeHeight(raw.height,kind),compare:raw.compare===true,periodOverride:raw.periodOverride?periodFrom(raw.periodOverride):null,
    text:safeText(raw.text,4000),url:safeUrl,
    ...(kind==='analysis'?{query:normalizeAnalysisQuery(raw.query)}:{}),
    ...(raw.appearance?{appearance:normalizeAppearance(raw.appearance)}:{}),
  };
}
export function normalizeDashboard(value:unknown):Dashboard {
  const raw=object(value);
  if(!Array.isArray(raw.widgets))throw Error('DASHBOARD_INVALID_WIDGETS');
  if(raw.widgets.length>MAX_WIDGETS)throw Error('DASHBOARD_TOO_MANY_WIDGETS');
  const widgets=raw.widgets.map(normalizeWidget);
  if(new Set(widgets.map(w=>w.id)).size!==widgets.length)throw Error('DASHBOARD_DUPLICATE_WIDGETS');
  return {id:typeof raw.id==='string'&&/^[a-zA-Z0-9-]{4,70}$/.test(raw.id)?raw.id:newId(),
    title:safeText(raw.title,90)||'Nuevo dashboard',description:safeText(raw.description,240),
    icon:safeText(raw.icon,8)||'📊',period:periodFrom(raw.period),widgets,
    isDefault:raw.isDefault===true,
    updatedAt:typeof raw.updatedAt==='string'&&!Number.isNaN(Date.parse(raw.updatedAt))?raw.updatedAt:new Date().toISOString()};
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
    const current=WIDTHS.indexOf(widget.width);
    const next=WIDTHS[Math.min(WIDTHS.length-1,Math.max(0,current+direction))];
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
  const safeWidth = WIDTHS.reduce((closest, candidate) =>
    Math.abs(candidate - width) < Math.abs(closest - width) ? candidate : closest, WIDTHS[0]);
  const widget = dashboard.widgets.find(entry => entry.id === widgetId);
  if (!widget) return dashboard;
  const safeNextHeight = safeHeight(height, widget.kind);
  if (safeWidth === widget.width && safeNextHeight === widget.height) return dashboard;
  return {...dashboard, widgets:dashboard.widgets.map(entry =>
    entry.id === widgetId ? {...entry,width:safeWidth,height:safeNextHeight} : entry)};
}

export function createDashboard(title='Nuevo dashboard'):Dashboard {
  return {id:newId(),title,description:'',icon:'📊',period:{key:'30d'},widgets:[],isDefault:false,updatedAt:new Date().toISOString()};
}
export function defaultDashboard():Dashboard {
  const dashboard=createDashboard('Visión general');
  dashboard.description='Actividad, automatización y calidad de atención en todos los canales.';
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
    kpi('Conversaciones', 'supportCases'),
    kpi('Atención humana', 'supportCases',[{field:'status',operator:'eq',value:'HUMAN_REQUIRED'}]),
    kpi('Automatizadas', 'supportCases',[],'status','AUTOMATED'),
    kpi('Errores técnicos', 'supportCases',[{field:'technicalStatus',operator:'eq',value:'ERROR'}]),
    chart('line','supportCases','Evolución de conversaciones'),
    chart('donut','supportCases','Distribución por canal','channel'),
    chart('bar','supportCases','Estado de las conversaciones','status'),
    chart('donut','supportEvaluations','Calidad de respuestas','verdict'),
    chart('hour','supportMessages','Actividad por horas'),
    chart('table','supportCases','Tipos de conversación','caseTypeId'),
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
  kpi:'Indicador KPI',bar:'Barras',donut:'Circular / donut',line:'Líneas',area:'Área',table:'Tabla',hour:'Actividad horaria',shortcut:'Acceso directo',text:'Texto',analysis:'Análisis avanzado',
};
export const PERIOD_LABELS:Record<PeriodKey,string>={
  today:'Hoy',yesterday:'Ayer','7d':'Últimos 7 días','30d':'Últimos 30 días','90d':'Últimos 90 días',
  thisMonth:'Este mes',previousMonth:'Mes anterior',all:'Todo',custom:'Rango personalizado',
};
