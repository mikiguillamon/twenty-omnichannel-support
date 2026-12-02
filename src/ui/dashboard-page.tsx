import { ExplorationBar, RecordExplorer } from './dashboard-exploration-panel.tsx';
import { activeViewPeriod, mergeExplorationFilters, withExploration, type ExplorationState, type ViewPeriod } from '../lib/dashboard-exploration.ts';
import type { DrilldownRequest } from '../lib/dashboard-drilldown.ts';
import { AnalysisEditor, AppearanceEditor } from './dashboard-analysis-editor.tsx';
import { DashboardTemplateReview } from './dashboard-template-review.tsx';
import { DashboardPublishPanel } from './dashboard-publish-panel.tsx';
import { exportDashboardTemplate, inspectDashboardTemplate, isDashboardTemplateBlocker } from '../lib/dashboard-template.ts';
import { defaultAnalysisQuery, defaultAppearance, normalizeAppearance } from '../lib/dashboard-advanced-config.ts';
import { validateAnalysis } from '../lib/dashboard-advanced-analytics.ts';
import { createNativePlan, type NativePlan, type NativeDashboardResult } from '../lib/dashboard-native-analytics.ts';
import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { copyToClipboard, openCommandConfirmationModal, useColorScheme, useLocation, useUserId } from 'twenty-sdk/front-component';
import { IDS } from '../constants/ids.ts';
import {
  WIDGET_LABELS, PERIOD_LABELS, MAX_DASHBOARDS, MAX_WIDGETS, MAX_WIDGET_FILTERS,
  createDashboard, defaultDashboard, makeWidget, newId, normalizeWidget, periodFrom,
  layoutDashboard, moveDashboardWidgetTo, resizePositionedWidget, createDraftHistory, applyDraftChange, undoDraft, redoDraft, GRID_COLUMNS, MAX_LAYOUT_ROWS,
  type Source, type WidgetKind, type Dashboard, type DashboardWidget, type DashboardFilter, type Period, type StoredDashboard,
} from '../lib/dashboard-model.ts';
import { loadDashboards, persistDashboard, removeDashboard, migrateLegacyDashboards, importDashboard, exportDashboard, MAX_DASHBOARD_IMPORT_LENGTH } from '../lib/dashboard-store.ts';
import { dashboardValues, fetchWorkspaceDataset, workspaceWidgetFields, type Dataset } from '../lib/dashboard-analytics.ts';
import {
  builtinDashboardCatalog, displayDashboardValue, fieldLabel, fieldOptions, loadDashboardCatalog,
  type DashboardCatalog, type DashboardField, type DashboardSource,
} from '../lib/dashboard-metadata.ts';
import { readDashboardRequest, resolveDashboardSelection, getDashboardLink } from '../lib/dashboard-links.ts';
import { findStandalonePageLayoutId } from '../lib/admin-navigation.ts';
import { canManageDashboardDefinitions } from '../lib/dashboard-access.ts';
import { DashboardVisualization } from '../front-components/dashboard-visualization.tsx';

const KINDS=Object.keys(WIDGET_LABELS) as WidgetKind[];
const PERIOD_KEYS=Object.keys(PERIOD_LABELS) as Period['key'][];
const NUMERIC=['sum','avg','min','max','distinct'];
const CALCULATIONS: Record<DashboardWidget['aggregation'], string> = {
  count: 'Contar registros', ratio: 'Porcentaje de registros', distinct: 'Valores únicos',
  sum: 'Suma', avg: 'Promedio', min: 'Mínimo', max: 'Máximo',
};
const WIDTHS=[3,4,6,8,12] as const;
const GRID_ROW_HEIGHT=48, GRID_GAP=12;
type GridGesture={id:string;pointerId:number;mode:'move'|'resize';base:Dashboard;startX:number;startY:number;cellWidth:number|null};
type GesturePreview={id:string;layout:Dashboard;targetId?:string};
type SourceResult = { signature: string; data?: Dataset; error?: string };
type NativeResult = { signature: string; result?: NativeDashboardResult; fallback?: boolean; error?: string };
type FilterDraft = DashboardFilter & { index?: number };
const emptyFilter: FilterDraft = { field: '', operator: 'eq', value: '' };
const filterModes = [['eq', 'Incluir'], ['neq', 'Excluir']] as const;
const filterConditions = {
  array: { eq: 'Incluye', neq: 'No incluye' },
  scalar: { eq: 'Es igual a', neq: 'Es distinto de' },
};

function referenceDates(fields: DashboardField[], kind: WidgetKind): DashboardField[] {
  return fields.filter(field => field.kind === 'dateTime' || (kind !== 'hour' && field.kind === 'date'));
}

function usingSource(widget: DashboardWidget, source: DashboardSource): DashboardWidget {
  const fields = [...source.fields.values()];
  const dates = referenceDates(fields, widget.kind);
  const dateField = dates.find(field => field.key === widget.dateField)?.key ?? dates[0]?.key ?? '';
  const groupBy = source.fields.has(widget.groupBy) ? widget.groupBy : fields[0]?.key ?? '';
  return { ...widget, dateField, groupBy };
}

function widgetDataMessage(widget: DashboardWidget, source: DashboardSource | undefined): string | undefined {
  if (widget.kind === 'text' || widget.kind === 'shortcut') return undefined;
  if (!source || workspaceWidgetFields(widget).some(key => !source.fields.has(key))) {
    return 'El objeto o alguno de sus campos ya no está disponible para tu usuario.';
  }
  if (widget.kind === 'line' || widget.kind === 'area' || widget.kind === 'hour' || widget.dateField) {
    if (!referenceDates([...source.fields.values()], widget.kind).some(field => field.key === widget.dateField)) {
      return widget.kind === 'hour' ? 'Selecciona un campo de fecha y hora.' : 'Selecciona un campo de fecha de referencia.';
    }
  }
  if (widget.kind === 'analysis') return validateAnalysis(widget.query??defaultAnalysisQuery(),source);
  if (widget.aggregation === 'ratio' && (!widget.ratioField || !widget.ratioValue)) return 'Selecciona el campo y el valor del porcentaje.';
  if (widget.aggregation === 'distinct' && !widget.valueField) return 'Selecciona un campo para contar sus valores únicos.';
  if (NUMERIC.includes(widget.aggregation) && widget.aggregation !== 'distinct' && !['number','rating'].includes(source.fields.get(widget.valueField)?.kind??'')) {
    return 'Selecciona un campo numérico para este cálculo.';
  }
  return undefined;
}

const responsiveDashboardStyles = `
.omni-dashboard { container-name: omni-dashboard; container-type: inline-size; }
.omni-dashboard__canvas { flex: 1 1 560px; min-width: 0; container-name: omni-dashboard-canvas; container-type: inline-size; }
.omni-dashboard__widget-editor { flex: 0 1 340px; min-width: min(300px, 100%); position: sticky; top: 12px; max-height: calc(100vh - 180px); overflow: auto; }
.omni-dashboard__widget { min-height: 0; }
.omni-dashboard__widget-header { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; justify-content: space-between; }
.omni-dashboard__handle { touch-action: none; user-select: none; }
.omni-dashboard__library { display: grid; grid-template-columns: repeat(auto-fit,minmax(130px,1fr)); gap: 8px; }
@media (prefers-reduced-motion: reduce) { .omni-dashboard__widget { transition: none !important; } }
.omni-dashboard__filter-editor { display: grid; gap: 12px; }
.omni-dashboard__filter-field { display: grid; gap: 5px; min-width: 0; }
.omni-dashboard__filter-mode { display: flex; gap: 6px; align-items: center; justify-content: center; }
.omni-dashboard__filter-mode input { margin: 0; }
.omni-dashboard__filter-mode:focus-within { outline: 2px solid currentColor; outline-offset: 2px; }
.omni-dashboard :is(button,input,select,summary):focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
.omni-dashboard :is(button, input, select):disabled { cursor: default; opacity: .65; }
@container omni-dashboard (width <= 960px) {
  .omni-dashboard__widget-editor { flex-basis: 100%; position: static; max-height: none; overflow: visible; }
}
@container omni-dashboard-canvas (width <= 800px) {
  .omni-dashboard__grid { --omni-dashboard-columns: 2; --omni-dashboard-auto-rows: auto; }
  .omni-dashboard__widget { --omni-dashboard-column: span 1; --omni-dashboard-row: auto; --omni-dashboard-min-height: var(--omni-dashboard-widget-height); }
  .omni-dashboard__widget[data-wide='true'] { --omni-dashboard-column: span 2; }
  .omni-dashboard__ghost { display: none; }
}
@container omni-dashboard-canvas (width <= 520px) {
  .omni-dashboard__grid { --omni-dashboard-columns: 1; }
  .omni-dashboard__widget[data-wide] { --omni-dashboard-column: span 1; }
}
`;

type DashboardPageProps = {
  embedded?: boolean;
  mode?: 'viewer'|'studio';
  enableLinks?: boolean;
  enableMigration?: boolean;
  previewDashboard?: Dashboard;
};

/** Published links and draft previews share the same reader, not the editor. */
export function DashboardViewer({previewDashboard,embedded=false}: Pick<DashboardPageProps,'previewDashboard'|'embedded'> = {}){
  const location=useLocation();
  const request=readDashboardRequest(location?.search??'');
  const key=previewDashboard?'preview:'+previewDashboard.id:request.kind==='dashboard'?request.id:request.kind;
  return <Dashboards key={key} mode="viewer" embedded={embedded} previewDashboard={previewDashboard}/>;
}

export function Dashboards(props:DashboardPageProps = {}){
  return props.mode==='studio'?<DashboardStudioAccess {...props}/>:<DashboardWorkspace {...props} mode="viewer"/>;
}

function DashboardStudioAccess(props:DashboardPageProps){
  const userId=useUserId();
  const [attempt,setAttempt]=useState(0);
  const [check,setCheck]=useState<{userId:string;status:'allowed'|'denied'|'failed'}>();
  const status=!userId?'denied':check?.userId===userId?check.status:'loading';
  useEffect(()=>{
    if(!userId)return;
    let live=true;
    void canManageDashboardDefinitions().then(allowed=>{
      if(live)setCheck({userId,status:allowed?'allowed':'denied'});
    }).catch(()=>{if(live)setCheck({userId,status:'failed'});});
    return()=>{live=false;};
  },[userId,attempt]);
  if(status==='allowed')return <DashboardWorkspace key={userId} {...props} mode="studio" previewDashboard={undefined}/>;
  return <section aria-label="Permisos de Dashboard Studio" style={{padding:16}}>
    {status==='loading'?<p role="status">Comprobando permisos de dashboards…</p>:status==='denied'
      ?<p role="alert">Dashboard Studio requiere el permiso Aplicaciones y acceso de lectura y escritura a Dashboards de soporte.</p>
      :<><p role="alert">No se pudieron comprobar los permisos de Dashboard Studio.</p><button type="button" onClick={()=>{setCheck(undefined);setAttempt(n=>n+1);}}>Reintentar</button></>}
  </section>;
}

function DashboardWorkspace({ embedded = false, mode = 'viewer', enableLinks = false, enableMigration = false, previewDashboard }: DashboardPageProps) {
  const isStudio=mode==='studio';
  const dark=useColorScheme()==='dark';
  const location=useLocation();
  const request=readDashboardRequest(isStudio||previewDashboard?'':location?.search??'');
  const gridRef=useRef<HTMLDivElement|null>(null);
  const gesture=useRef<GridGesture|null>(null);
  const pendingGesture=useRef<GesturePreview|null>(null);
  const [gesturePreview,setGesturePreview]=useState<GesturePreview|null>(null);
  const [gestureId,setGestureId]=useState<string|null>(null);
  const [libraryOpen,setLibraryOpen]=useState(false);
  const [stored,setStored]=useState<StoredDashboard[]>([]);
  const [active,setActive]=useState('');
  const [history,setHistory]=useState(()=>createDraftHistory(null));
  const draft=history.present;
  function setDraft(value:Dashboard|null){setHistory(createDraftHistory(value));}
  const [editing,setEditing]=useState(false);
  const [editingWidget,setEditingWidget]=useState<string|null>(null);
  const [editorTab,setEditorTab]=useState<'data'|'appearance'|'layout'>('data');
  const [loading,setLoading]=useState(!previewDashboard);
  const [loadError,setLoadError]=useState('');
  const [previewing,setPreviewing]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [feedback,setFeedback]=useState('');
  const [reload,setReload]=useState(0);
  const [catalogState,setCatalogState]=useState<{ catalog: DashboardCatalog; fallback?: boolean } | null>(null);
  const [sourceResults,setSourceResults]=useState<Partial<Record<Source,SourceResult>>>({});
  const [nativeResults,setNativeResults]=useState<Record<string,NativeResult>>({});
  const [importOpen,setImportOpen]=useState(false);
  const [importJson,setImportJson]=useState('');
  const [importCandidate,setImportCandidate]=useState<Dashboard|null>(null);
  const [linkHelp,setLinkHelp]=useState<{id:string;url:string}|null>(null);
  const [publishId,setPublishId]=useState<string|null>(null);
  const [addKind,setAddKind]=useState<WidgetKind>('kpi');
  const [addSource,setAddSource]=useState<Source>('supportCases');
  const [exploration,setExploration]=useState<ExplorationState>({dashboardId:'',filters:[]});
  const [viewPeriod,setViewPeriod]=useState<ViewPeriod>();
  const [drilldown,setDrilldown]=useState<DrilldownRequest>();
  const [filterDraft, setFilterDraft] = useState<FilterDraft>(emptyFilter);
  const filterModeName = useId();

  const bg=dark?'#1D232C':'#F8FAFC';
  const surface=dark?'#252D38':'#FFFFFF';
  const fg=dark?'#F4F6FA':'#20252D';
  const muted=dark?'#AAB6C6':'#657385';
  const border=dark?'#455164':'#E1E6ED';
  const accent='#5363E9';
  const basic={fontFamily:'inherit',color:fg};
  const btn={...basic,background:surface,border:'1px solid '+border,borderRadius:7,padding:'8px 11px',fontSize:12,cursor:'pointer'};
  const primary={...btn,background:accent,borderColor:accent,color:'#FFFFFF'};
  const field={...btn,width:'100%',boxSizing:'border-box' as const,fontSize:13,padding:'9px 10px',cursor:'auto'};
  const card={background:surface,border:'1px solid '+border,borderRadius:10,padding:16,boxSizing:'border-box' as const};
  const selection=resolveDashboardSelection(stored.map(row=>row.dashboard.id),request,active);
  const selected=stored.find(d=>d.dashboard.id===selection)??null;
  const dashboard=previewDashboard??(isStudio?draft??selected?.dashboard??null:loading||loadError?null:selected?.dashboard??null);
  const showPublication=Boolean(isStudio&&enableLinks&&dashboard&&selected?.storage==='dedicated'&&!editing&&!loading&&!loadError&&publishId===dashboard.id);
  const linkedUnavailable=!isStudio&&!previewDashboard&&request.kind!=='list'&&!dashboard&&!loading&&!loadError;
  const widget=draft?.widgets.find(w=>w.id===editingWidget)??null;
  const canvas=dashboard?layoutDashboard(dashboard):null;
  const canvasWidgets=[...(canvas?.widgets??[])].sort((a,b)=>a.position!.y-b.position!.y||a.position!.x-b.position!.x);
  const canvasBottom=canvasWidgets.reduce((bottom,w)=>Math.max(bottom,w.position!.y+w.height),0);
  const dirty=Boolean(editing&&draft&&(history.initial!==draft||!stored.some(row=>row.dashboard.id===draft.id)));
  const ghost=gesturePreview?.layout.widgets.find(w=>w.id===gesturePreview.id);
  const catalog = catalogState?.catalog ?? builtinDashboardCatalog;
  const availableSources = [...catalog.values()].sort((a,b) => a.label.localeCompare(b.label, 'es'));
  const addSourceKey = catalog.has(addSource) ? addSource : availableSources[0]?.key ?? '';
  const nativePlans = new Map<string,NativePlan>();
  const sessionFilters=!editing&&exploration.dashboardId===dashboard?.id?exploration.filters:[];
  const temporaryPeriod=activeViewPeriod(dashboard,viewPeriod,editing);
  const queryPeriod:Period=temporaryPeriod?.period??dashboard?.period??{key:'30d'};
  const effectiveWidgets=(previewing?[]:dashboard?.widgets??[]).map(item=>withExploration(item,sessionFilters));
  const canExplore=Boolean(catalogState&&!catalogState.fallback&&!editing);
  const panelTheme={button:btn,field,surface:card,muted};
  if(catalogState&&!catalogState.fallback)for(const item of effectiveWidgets){
    const source=catalogState.catalog.get(item.source);
    if(!source||widgetDataMessage(item,source))continue;
    const plan=createNativePlan(source,item,queryPeriod as Period);
    if(plan)nativePlans.set(item.id,plan);
  }
  const nativeSignature=JSON.stringify([...nativePlans].map(([id,plan])=>[id,plan.signature]));
  const fieldsBySource = new Map<Source, Set<string>>();
  for (const item of effectiveWidgets) {
    if (!catalogState || catalogState.fallback || item.kind === 'text' || item.kind === 'shortcut') continue;
    const plan=nativePlans.get(item.id),result=nativeResults[item.id];
    if(plan&&!(result?.signature===plan.signature&&result.fallback))continue;
    const source = catalog.get(item.source);
    const keys = workspaceWidgetFields(item);
    if (!source || keys.some(key => !source.fields.has(key))) continue;
    const fields = fieldsBySource.get(item.source) ?? new Set<string>();
    keys.forEach(key => fields.add(key));
    if (item.id === editingWidget && source.fields.has(filterDraft.field)) fields.add(filterDraft.field);
    fieldsBySource.set(item.source, fields);
  }
  const queries = [...fieldsBySource].map(([source,keys]) => {
    const fields = [...keys].sort();
    return { source, fields, signature: JSON.stringify(fields) };
  });
  const sourceSignature = JSON.stringify(queries.map(({source,signature}) => [source,signature]).sort());

  useEffect(()=>{
    if(previewDashboard)return;
    let live=true;
    setLoading(true);setLoadError('');setError('');
    void loadDashboards(new RestApiClient(),{includeLegacy: isStudio}).then(rows=>{
      if(!live)return;
      setStored(rows);
      setActive(current=>rows.some(row=>row.dashboard.id===current)?current:rows[0]?.dashboard.id??'');
    }).catch(()=>{if(live){setStored([]);setLoadError('No se pudieron cargar los dashboards. Comprueba el acceso a Dashboards de soporte y vuelve a intentarlo.');}})
      .finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;};
  },[reload,isStudio,previewDashboard]);

  useEffect(() => {
    let live = true;
    void loadDashboardCatalog().then(next => {
      if (live) setCatalogState({ catalog: next });
    }).catch(() => {
      if (live) setCatalogState({ catalog: builtinDashboardCatalog, fallback: true });
    });
    return () => { live = false; };
  }, [reload]);

  // A small bounded queue shares identical native requests within this batch.
  // Old responses cannot update the active dashboard after a query or catalog change.
  useEffect(()=>{
    if(!catalogState||catalogState.fallback)return;
    const signal={cancelled:false};
    const api=new RestApiClient();
    const cache=new Map<string,Promise<unknown>>();
    const pending=[...nativePlans].filter(([id,plan])=>nativeResults[id]?.signature!==plan.signature);
    async function worker(){
      while(!signal.cancelled&&pending.length){
        const next=pending.shift();if(!next)return;
        const [id,plan]=next;
        try{
          const result=await plan.execute(api,signal,cache);
          if(!signal.cancelled)setNativeResults(prev=>({...prev,[id]:{signature:plan.signature,result}}));
        }catch(error){
          if(signal.cancelled)return;
          const status=error&&typeof error==='object'&&'status' in error?error.status:undefined;
          // Authorization errors are not an invitation to try a different identity.
          const blocked=status===401||status===403;
          setNativeResults(prev=>({...prev,[id]:{signature:plan.signature,...(blocked?{error:'No tienes permiso para consultar estos datos.'}:{fallback:true})}}));
        }
      }
    }
    void Promise.all(Array.from({length:Math.min(3,pending.length)},()=>worker()));
    return()=>{signal.cancelled=true;};
  },[nativeSignature,catalogState]);

  useEffect(()=>{
    if (!catalogState || catalogState.fallback) return;
    const signal={cancelled:false};
    const api=new RestApiClient();
    for(const {source,fields,signature} of queries){
      const definition = catalogState.catalog.get(source);
      if (!definition || sourceResults[source]?.signature === signature) continue;
      void fetchWorkspaceDataset(definition,fields,api,signal).then(data=>{
        if(!signal.cancelled)setSourceResults(prev=>({...prev,[source]:{ signature,data }}));
      }).catch(()=>{
        if(!signal.cancelled)setSourceResults(prev=>({...prev,[source]:{ signature,error:'No se pudo consultar '+definition.label+'. Prueba a actualizar los datos.' }}));
      });
    }
    return()=>{signal.cancelled=true;};
  },[sourceSignature,catalogState]);

  function clearExploration(){setExploration({dashboardId:dashboard?.id??'',filters:[]});setDrilldown(undefined);}
  function applyExploration(source:string,filters:DashboardFilter[]):boolean{
    if(!canExplore||!dashboard)return false;
    try{const next=mergeExplorationFilters(sessionFilters,source,filters,catalog,dashboard);setExploration({dashboardId:dashboard.id,filters:next});setDrilldown(undefined);setError('');return true;}
    catch{setError('No se pudo aplicar el filtro. Comprueba los campos disponibles y el máximo de ocho filtros.');return false;}
  }
  function openRecords(widget:DashboardWidget,filters:DashboardFilter[]=[]){
    if(!canExplore||!dashboard||widgetDataMessage(widget,catalog.get(widget.source)))return;
    const source=catalog.get(widget.source);
    if(!source||filters.some(filter=>!source.fields.has(filter.field)))return;
    setDrilldown({dashboardId:dashboard.id,widget:{...widget,filters:[...widget.filters,...filters]},period:queryPeriod,now:new Date()});
  }
  function changePeriod(period:Period){
    if(!dashboard)return;
    if(editing)mutate(d=>({...d,period}));else setViewPeriod({dashboardId:dashboard.id,period});
    setDrilldown(undefined);
  }

  function startEdit(){
    if(!isStudio||!dashboard||busy)return;
    clearExploration();setViewPeriod(undefined);setPublishId(null);
    setDraft(dashboard);
    setEditing(true);setEditingWidget(null);setLibraryOpen(false);setFeedback('');setError('');
  }
  async function cancelEdit(){
    if(!isStudio||busy)return;
    clearGesture();
    if(dirty){
      const result=await openCommandConfirmationModal({
        title:'¿Descartar cambios?',subtitle:'Se perderán los cambios del borrador que no se han guardado.',
        confirmButtonText:'Descartar',confirmButtonAccent:'danger',
      });
      if(result!=='confirm')return;
    }
    setDraft(null);setEditing(false);setEditingWidget(null);setLibraryOpen(false);setError('');
  }
  function mutate(updater:(d:Dashboard)=>Dashboard){
    if(!isStudio||!editing||busy)return;
    setHistory(previous=>applyDraftChange(previous,updater));
  }
  function changeHistory(direction:'undo'|'redo'){
    if(!isStudio||!editing||busy)return;
    clearGesture();setFilterDraft(emptyFilter);
    setHistory(previous=>direction==='undo'?undoDraft(previous):redoDraft(previous));
  }
  function selectWidget(id:string,tab?:'data'|'appearance'|'layout'){
    if(!editing||busy)return;
    if(id!==editingWidget){setEditingWidget(id);setFilterDraft(emptyFilter);setEditorTab(tab??'data');}
    else if(tab)setEditorTab(tab);
  }
  function changeWidget(id:string,update:(w:DashboardWidget)=>DashboardWidget){
    mutate(d=>({...d,widgets:d.widgets.map(w=>w.id===id?normalizeWidget(update(w)):w)}));
  }
  function modifyWidget(id:string,partial:Partial<DashboardWidget>){
    changeWidget(id,w=>({...w,...partial}));
  }
  function clearGesture(){
    gesture.current=null;pendingGesture.current=null;setGesturePreview(null);setGestureId(null);
  }
  function startGesture(event:ReactPointerEvent<HTMLButtonElement>,id:string,mode:'move'|'resize'){
    if(!isStudio||!editing||!draft||busy||gesture.current||event.button!==0||!Number.isFinite(event.clientX)||!Number.isFinite(event.clientY))return;
    selectWidget(id,mode==='resize'?'layout':undefined);
    let cellWidth:number|null=null;
    // The Remote DOM host may not implement synchronous geometry. Do not
    // estimate a column width: use target cards and the exact inspector instead.
    try{
      const bounds=gridRef.current?.getBoundingClientRect();
      if(bounds&&Number.isFinite(bounds.width)&&bounds.width>800)cellWidth=(bounds.width+GRID_GAP)/GRID_COLUMNS;
      else if(bounds)void Promise.resolve(bounds).catch(()=>{});
    }catch{/* Remote host does not expose a measurable grid. */}
    if(mode==='resize'&&cellWidth===null){
      setFeedback('En este tamaño o renderer, ajusta las dimensiones desde Posición.');
      return;
    }
    gesture.current={id,pointerId:event.pointerId,mode,base:draft,startX:event.clientX,startY:event.clientY,cellWidth};
    setGestureId(id);
    if(cellWidth!==null){
      try{void Promise.resolve(event.currentTarget.setPointerCapture(event.pointerId)).catch(()=>{});}catch{/* Grid events remain available. */}
    }
  }
  function previewGesture(layout:Dashboard,targetId?:string){
    const current=gesture.current;
    if(!current)return;
    const previous=pendingGesture.current;
    if(layout===current.base){
      if(previous){pendingGesture.current=null;setGesturePreview(null);}
      return;
    }
    const before=previous?.layout.widgets.find(w=>w.id===current.id),after=layout.widgets.find(w=>w.id===current.id);
    if(previous&&before&&after&&before.position?.x===after.position?.x&&before.position?.y===after.position?.y&&before.width===after.width&&before.height===after.height&&previous.targetId===targetId)return;
    const next={id:current.id,layout,targetId};pendingGesture.current=next;setGesturePreview(next);
  }
  function trackGesture(x:number,y:number,pointerId:number){
    const current=gesture.current;
    if(!current||current.pointerId!==pointerId||current.cellWidth===null||!Number.isFinite(x)||!Number.isFinite(y))return;
    const w=current.base.widgets.find(widget=>widget.id===current.id);
    if(!w?.position)return;
    const dx=x-current.startX,dy=y-current.startY;
    if(Math.hypot(dx,dy)<4){previewGesture(current.base);return;}
    const cols=Math.round(dx/current.cellWidth),rows=Math.round(dy/(GRID_ROW_HEIGHT+GRID_GAP));
    const next=current.mode==='move'
      ?moveDashboardWidgetTo(current.base,w.id,w.position.x+cols,w.position.y+rows)
      :resizePositionedWidget(current.base,w.id,w.width+cols,w.height+rows);
    previewGesture(next);
  }
  function targetGesture(target:DashboardWidget,pointerId:number){
    const current=gesture.current;
    if(!current||current.pointerId!==pointerId||current.cellWidth!==null||current.mode!=='move'||!target.position)return;
    if(target.id===current.id){previewGesture(current.base);return;}
    previewGesture(moveDashboardWidgetTo(current.base,current.id,target.position.x,target.position.y),target.id);
  }
  function finishGesture(pointerId:number){
    const current=gesture.current;
    if(!current||current.pointerId!==pointerId)return;
    const next=pendingGesture.current?.layout;
    clearGesture();
    if(next)mutate(d=>d===current.base?next:d);
  }
  function moveByKeyboard(id:string,key:string){
    const delta=key==='ArrowLeft'?[-1,0]:key==='ArrowRight'?[1,0]:key==='ArrowUp'?[0,-1]:key==='ArrowDown'?[0,1]:null;
    if(!delta)return false;
    clearGesture();
    mutate(d=>{
      const w=d.widgets.find(widget=>widget.id===id);
      return w?.position?moveDashboardWidgetTo(d,id,w.position.x+delta[0],w.position.y+delta[1]):d;
    });
    return true;
  }
  async function copyDashboardLink(){
    if(!isStudio||!dashboard||!enableLinks||editing||!selected||selected.storage!=='dedicated')return;
    const id=dashboard.id;
    let url:string|null=null;
    try{
      const pageLayoutId=await findStandalonePageLayoutId(IDS.LAYOUT_SUPPORT_HOME);
      if(!pageLayoutId||!location)throw Error('DASHBOARD_PAGE_UNAVAILABLE');
      url=getDashboardLink({origin:location.origin,pathname:'/page/'+encodeURIComponent(pageLayoutId),search:''},id);
      if(!url)throw Error('DASHBOARD_LINK_UNAVAILABLE');
      setLinkHelp({id,url});
      await copyToClipboard(url);
      setFeedback('Enlace del dashboard copiado.');
    }catch{setError(url?'No se pudo copiar. Selecciona el enlace del campo inferior.':'No se pudo generar el enlace de consulta. Comprueba que la página de dashboards esté instalada.');}
  }
  async function migrateLegacy(){
    if(!isStudio||!enableMigration||busy||editing)return;
    setBusy(true);setError('');setFeedback('');
    try{
      const count=await migrateLegacyDashboards(new RestApiClient());
      setFeedback(count?`${count} dashboard(s) migrados sin eliminar los originales.`:'No hay dashboards pendientes de migración.');
      setReload(n=>n+1);
    }catch{setError('No se pudieron migrar los dashboards. No se han eliminado los registros antiguos. Comprueba tus permisos e inténtalo de nuevo.');}
    finally{setBusy(false);}
  }
  async function save(){
    if(!isStudio||!editing||!draft||busy)return;
    clearGesture();
    setBusy(true);setError('');
    try{
      const entry=stored.find(d=>d.dashboard.id===draft.id);
      const updated={...draft,updatedAt:new Date().toISOString()};
      const api=new RestApiClient();
      const id=await persistDashboard(api,updated,entry?.storage==='dedicated'?entry.settingId:null);
      if(updated.isDefault){
        for(const row of stored.filter(row=>row.dashboard.isDefault&&row.dashboard.id!==updated.id&&row.settingId)){
          await persistDashboard(api,{...row.dashboard,isDefault:false},row.storage==='dedicated'?row.settingId:null);
        }
      }
      setStored(current=>[...current.filter(row=>row.dashboard.id!==updated.id)
        .map(row=>updated.isDefault?{...row,dashboard:{...row.dashboard,isDefault:false}}:row),{settingId:id,dashboard:updated,storage:'dedicated'}]);
      setActive(updated.id);setDraft(null);setEditing(false);setEditingWidget(null);setLibraryOpen(false);
      setFeedback('Dashboard guardado en este workspace.');
    }catch(cause){
      setError(cause instanceof Error && cause.message==='DASHBOARD_CONFIG_TOO_LARGE'
        ?'El diseño supera los 45.000 caracteres permitidos. Reduce el contenido del borrador antes de guardar.'
        :'No se pudo guardar el dashboard. Revisa los permisos e inténtalo de nuevo.');
    }
    finally{setBusy(false);}
  }
  async function createNew(copy=false){
    if(!isStudio||editing||busy||loading||loadError)return;
    if(stored.length>=MAX_DASHBOARDS)return setError('Máximo de 30 dashboards por workspace.');
    const next=copy&&dashboard?{...dashboard,id:newId(),title:dashboard.title+' (copia)',isDefault:false,
      widgets:dashboard.widgets.map(w=>({...w,id:newId()}))}:createDashboard();
    setActive(next.id);setDraft(next);setEditing(true);setEditingWidget(null);setLibraryOpen(true);setError('');setFeedback('');
  }
  async function archive(){
    if(!isStudio||editing||!selected?.settingId||busy)return;
    const result=await openCommandConfirmationModal({
      title:'¿Archivar este dashboard?',subtitle:'Dejará de mostrarse. Retira antes los accesos del menú que ya no necesites: no se eliminan automáticamente. Sus datos se conservan.',
      confirmButtonText:'Archivar',confirmButtonAccent:'danger',
    });
    if(result!=='confirm')return;
    setBusy(true);setError('');
    try{
      const api=new RestApiClient();
      const recordId=selected.storage==='legacy'
        ?await persistDashboard(api,selected.dashboard,null):selected.settingId;
      await removeDashboard(api,recordId);
      setStored(current=>current.filter(row=>row.dashboard.id!==selected.dashboard.id));
      setActive('');setFeedback('Dashboard archivado.');
    }catch{setError('No se pudo archivar. Comprueba los permisos de Ajustes de soporte.');}
    finally{setBusy(false);}
  }
  function importConfig(){
    if(!isStudio||editing||busy||loading||loadError)return;
    try{
      if(stored.length>=MAX_DASHBOARDS)throw Error('limit');
      const next=importDashboard(importJson);
      setImportCandidate(next);setError('');
    }catch(cause){
      setError(cause instanceof Error && cause.message==='DASHBOARD_CONFIG_TOO_LARGE'
        ?'La definición del dashboard supera los 45.000 caracteres permitidos.'
        :'Comprueba que el JSON sea una exportación de dashboard de versión 2 o 3.');
    }
  }
  function confirmImport(){
    if(!isStudio||editing||busy||!importCandidate||!catalogState||catalogState.fallback||stored.length>=MAX_DASHBOARDS)return;
    if(inspectDashboardTemplate(importCandidate,catalogState.catalog).some(isDashboardTemplateBlocker))return;
    setDraft(importCandidate);setActive(importCandidate.id);setEditing(true);setEditingWidget(null);setLibraryOpen(false);
    setImportCandidate(null);setImportOpen(false);setImportJson('');setError('');
  }
  async function copyTemplate(){
    if(!isStudio||!dashboard)return;
    const result=await openCommandConfirmationModal({title:'¿Copiar plantilla portable?',subtitle:'Se omiten los filtros, valores de porcentaje y enlaces. Revisa los títulos, etiquetas y textos antes de compartir la configuración.',confirmButtonText:'Copiar plantilla'});
    if(result!=='confirm')return;
    try{await copyToClipboard(exportDashboardTemplate(dashboard));setFeedback('Plantilla copiada. Importa el JSON en el workspace de destino.');}
    catch{setError('No se pudo copiar la plantilla. Comprueba el tamaño y los permisos del portapapeles.');}
  }
  async function downloadConfig(){
    if(!isStudio||!dashboard)return;
    try{
      await copyToClipboard(exportDashboard(dashboard));
      setFeedback('Configuración JSON copiada al portapapeles.');
    }catch(cause){
      setError(cause instanceof Error && cause.message==='DASHBOARD_CONFIG_TOO_LARGE'
        ?'El diseño supera los 45.000 caracteres permitidos. Reduce el contenido antes de exportarlo.'
        :'No se pudo copiar el JSON. Comprueba los permisos del portapapeles.');
    }
  }
  function resetData(){
    setDrilldown(undefined);setSourceResults({});setNativeResults({});setCatalogState(null);setReload(n=>n+1);
  }
  function addWidget(){
    if(!isStudio||!editing||!draft||busy)return;
    if(draft.widgets.length>=MAX_WIDGETS)return setError('Máximo de 36 widgets por dashboard.');
    const source = catalog.get(addSourceKey);
    const base = makeWidget(addKind,addSourceKey || 'supportCases');
    const next = source ? usingSource(base,source) : base;
    setFilterDraft(emptyFilter);
    mutate(d=>({...d,widgets:[...d.widgets,next]}));setEditingWidget(next.id);setEditorTab('data');setLibraryOpen(false);
  }
  function renderChart(original:DashboardWidget){
    const w=effectiveWidgets.find(item=>item.id===original.id)??original;
    const source = catalogState?.catalog.get(w.source);
    const query = queries.find(item => item.source === w.source);
    const result = sourceResults[w.source];
    const current = query && result?.signature === query.signature ? result : undefined;
    const message = catalogState?.fallback
      ? 'No se pudieron comprobar los permisos de los datos. Pulsa Actualizar datos.'
      : catalogState ? widgetDataMessage(w, source) : undefined;
    const plan=nativePlans.get(w.id),saved=nativeResults[w.id];
    const native=plan&&saved?.signature===plan.signature?saved:undefined;
    const useRecords=!plan||native?.fallback;
    return <DashboardVisualization widget={w} period={queryPeriod}
      native={native?.result} data={useRecords?current?.data:undefined} sourceError={message??native?.error??(useRecords?current?.error:undefined)} dark={dark}
      actions={canExplore?{filter:filters=>{applyExploration(w.source,filters);},records:filters=>openRecords(w,filters)}:undefined}/>;
  }

  function widgetEditor(w:DashboardWidget){
    function change<K extends keyof DashboardWidget>(name:K,value:DashboardWidget[K]) { modifyWidget(w.id,{[name]:value}); }
    const source = catalog.get(w.source);
    const fields = [...(source?.fields.values() ?? [])];
    const selectedFilterField = source?.fields.get(filterDraft.field);
    const filterIndex = filterDraft.index;
    const showFilterEditor = filterIndex !== undefined || w.filters.length < MAX_WIDGET_FILTERS;
    const canApplyFilter = Boolean(selectedFilterField && filterDraft.value.trim() && filterDraft.value.length <= 120);
    const filterLabel = { fontSize: 12, fontWeight: 550 };
    const numeric = fields.filter(field => (field.kind === 'number'||field.kind === 'rating'));
    const dates = referenceDates(fields, w.kind);
    const aggregationOptions: DashboardWidget['aggregation'][] = ['count', 'ratio', 'distinct'];
    if (numeric.length) aggregationOptions.push('sum', 'avg', 'min', 'max');
    if (!aggregationOptions.includes(w.aggregation)) aggregationOptions.push(w.aggregation);
    const optionsFor = (values: DashboardField[], selected: string) => <>
      {selected && !values.some(value => value.key === selected) && <option value={selected} disabled>{fieldLabel(source, selected)} · No disponible</option>}
      {values.map(value => <option key={value.key} value={value.key}>{value.label}</option>)}
    </>;
    function applyFilter() {
      if (!canApplyFilter) return;
      const filter = { field: filterDraft.field, operator: filterDraft.operator, value: filterDraft.value.trim() };
      const filters = filterIndex === undefined ? [...w.filters, filter] : w.filters.map((item, index) => index === filterIndex ? filter : item);
      change('filters', filters);
      setFilterDraft(emptyFilter);
    }
    function removeFilter(index: number) {
      change('filters', w.filters.filter((_, position) => position !== index));
      if (filterIndex === index) setFilterDraft(emptyFilter);
      else if (filterIndex !== undefined && filterIndex > index) setFilterDraft({ ...filterDraft, index: filterIndex - 1 });
    }
    function valueInput(key: string, value: string, onChange: (value: string) => void, placeholder: string) {
      const selectedField = source?.fields.get(key);
      const choices = fieldOptions(selectedField);
      if (choices.length) return <select style={field} value={value} onChange={e=>onChange(e.target.value)} aria-label={placeholder}>
        <option value="">{placeholder}</option>
        {value && !choices.some(choice => choice.value === value) && <option value={value}>{value}</option>}
        {choices.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
      </select>;
      const inputType = selectedField?.kind === 'number' ? 'number' : selectedField?.kind === 'date' ? 'date' : 'text';
      const dataset = sourceResults[w.source]?.data;
      const sample = dataset?.complete && selectedField && inputType === 'text'
        ? [...new Set(dataset.rows.flatMap(row => dashboardValues(row[key])))].filter(value => value.length <= 120)
          .slice(0, 60).sort((a,b) => a.localeCompare(b, 'es'))
        : [];
      return <>
        <input style={field} type={inputType} step={inputType === 'number' ? 'any' : undefined} value={value}
          maxLength={120} placeholder={placeholder} aria-label={placeholder} onChange={e=>onChange(e.target.value)}/>
        {sample.length>0&&<select style={{...field,marginTop:6}} aria-label={'Valores encontrados para '+selectedField?.label}
          value={sample.includes(value)?value:''} onChange={e=>onChange(e.target.value)}>
          <option value="">Elegir un valor encontrado</option>
          {sample.map(item => <option key={item} value={item}>{item}</option>)}
        </select>}
      </>;
    }
    return <section style={{...card,display:'flex',flexDirection:'column',gap:13}} aria-label="Configurar widget">
      <div style={{display:'flex',justifyContent:'space-between',gap:8}}>
        <div style={{minWidth:0}}><span style={{fontSize:11,color:muted}}>Inspector · {WIDGET_LABELS[w.kind]}</span><div style={{fontSize:14,fontWeight:650,overflowWrap:'anywhere'}}>{w.title}</div></div>
        <button type="button" style={btn} onClick={()=>setEditingWidget(null)}>Cerrar ×</button>
      </div>
      <div role="group" aria-label="Configuración del widget" style={{display:'flex',gap:5,flexWrap:'wrap'}}>{(['data','appearance','layout'] as const).map(tab=><button type="button" key={tab} style={editorTab===tab?primary:btn} aria-pressed={editorTab===tab} onClick={()=>setEditorTab(tab)}>{tab==='data'?'Datos':tab==='appearance'?'Estilo':'Posición'}</button>)}</div>
      {editorTab==='appearance'?<AppearanceEditor appearance={w.appearance??defaultAppearance()} onChange={value=>change('appearance',value)} styles={{field,btn,muted}}/>:editorTab==='data'&&<>
      <label style={{fontSize:12}}>Título<input style={field} value={w.title} maxLength={90}
        onChange={e=>change('title',e.target.value)}/></label>
      <label style={{fontSize:12}}>Tipo de widget<select style={field} value={w.kind}
        onChange={e=>{const kind=e.target.value as WidgetKind;modifyWidget(w.id,{kind,...(kind==='analysis'?{query:w.query??defaultAnalysisQuery()}:{})});}}>{KINDS.map(k=><option key={k} value={k}>{WIDGET_LABELS[k]}</option>)}</select></label>
      {w.kind==='text'?<label style={{fontSize:12}}>Contenido<textarea style={{...field,minHeight:120}} value={w.text} maxLength={4000} onChange={e=>change('text',e.target.value)}/></label>:
      w.kind==='shortcut'?<label style={{fontSize:12}}>URL HTTPS o ruta interna<input style={field} value={w.url} placeholder="/objects/supportCases" onChange={e=>change('url',e.target.value)}/></label>:<>
        <label style={{fontSize:12}}>Objeto de Twenty<select style={field} value={w.source} disabled={!catalogState} onChange={e=>{
          const next = catalog.get(e.target.value);
          if (!next) return;
          setFilterDraft(emptyFilter);
          changeWidget(w.id,previous=>usingSource({...makeWidget(previous.kind,next.key,previous.title),id:previous.id,width:previous.width,height:previous.height,compare:previous.compare,appearance:previous.appearance}, next));
        }}>
          {!source && <option value={w.source} disabled>{w.source} · No disponible</option>}
          {availableSources.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}
        </select></label>
        {w.kind==='analysis'?<AnalysisEditor query={w.query??defaultAnalysisQuery()} fields={fields} onChange={value=>change('query',value)} styles={{field,btn,muted}}/>:<>
        <label style={{fontSize:12}}>Cálculo<select style={field} value={w.aggregation} onChange={e=>change('aggregation',e.target.value as DashboardWidget['aggregation'])}>
          {aggregationOptions.map(value => <option key={value} value={value}>{CALCULATIONS[value]}</option>)}</select></label>
        {NUMERIC.includes(w.aggregation)&&<label style={{fontSize:12}}>Campo del cálculo<select style={field} value={w.valueField}
          onChange={e=>change('valueField',e.target.value)}><option value="">Selecciona un campo</option>{optionsFor(w.aggregation==='distinct'?fields:numeric,w.valueField)}</select></label>}
        {w.aggregation==='ratio'&&<>
          <label style={{fontSize:12}}>Campo del porcentaje<select style={field} value={w.ratioField}
            onChange={e=>modifyWidget(w.id,{ratioField:e.target.value,ratioValue:''})}>
            <option value="">Selecciona un campo</option>{optionsFor(fields,w.ratioField)}</select></label>
          <label style={{fontSize:12}}>Valor que debe coincidir{valueInput(w.ratioField,w.ratioValue,value=>change('ratioValue',value),'Valor del porcentaje')}</label>
        </>}
        {['bar','donut','table'].includes(w.kind)&&<label style={{fontSize:12}}>Agrupar por<select style={field} value={w.groupBy} onChange={e=>change('groupBy',e.target.value)}>
          <option value="">Sin grupos</option>{optionsFor(fields,w.groupBy)}</select></label>}
        </>}
        <label style={{fontSize:12}}>Fecha de referencia<select style={field} value={w.dateField}
          onChange={e=>change('dateField',e.target.value)}><option value="">Sin fecha</option>{optionsFor(dates,w.dateField)}</select></label>
        <label style={{fontSize:12}}>Filtro temporal<select style={field} value={w.periodOverride?.key??'inherit'} onChange={e=>change('periodOverride',e.target.value==='inherit'?null:{key:e.target.value as Period['key']})}>
          <option value="inherit">Heredar del dashboard</option>{PERIOD_KEYS.filter(k=>k!=='custom').map(k=><option key={k} value={k}>{PERIOD_LABELS[k]}</option>)}</select></label>
        {w.kind!=='analysis'&&<label style={{display:'flex',alignItems:'center',gap:7,fontSize:12}}>
          <input type="checkbox" checked={w.compare} onChange={e=>change('compare',e.target.checked)}/>Comparar con período anterior</label>}
        <section className="omni-dashboard__filter-editor" aria-label="Filtros del widget" style={{ borderBlock: '1px solid ' + border, paddingBlock: 14 }}>
          <header>
            <h3 style={{ margin: 0, fontSize: 14 }}>Filtros del widget</h3>
            {w.filters.length > 1 && <p style={{ margin: '4px 0 0', color: muted, fontSize: 12 }}>Los registros deben cumplir todos los filtros.</p>}
          </header>
          {w.filters.length > 0 && <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {w.filters.map((filter, index) => {
              const name = fieldLabel(source, filter.field);
              const definition = source?.fields.get(filter.field);
              const condition = filterConditions[definition?.kind === 'array' ? 'array' : 'scalar'][filter.operator];
              return <li key={index} style={{ display: 'grid', gap: 4, fontSize: 12, paddingBlock: 8, borderBottom: '1px solid ' + border }}>
                <strong style={{ overflowWrap: 'anywhere' }}>{name}</strong>
                <span style={{ color: muted, overflowWrap: 'anywhere' }}>{condition} {displayDashboardValue(definition, filter.value)}</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button style={{ ...btn, padding: '5px 9px' }} type="button" aria-label={'Editar filtro de ' + name}
                    onClick={() => setFilterDraft({ ...filter, index })}>Editar</button>
                  <button style={{ ...btn, padding: '5px 9px' }} type="button" aria-label={'Quitar filtro de ' + name}
                    onClick={() => removeFilter(index)}>Quitar</button>
                </div>
              </li>;
            })}
          </ul>}
          {showFilterEditor ? <div className="omni-dashboard__filter-editor">
            <label className="omni-dashboard__filter-field" style={filterLabel}>Campo
              <select style={field} value={filterDraft.field} aria-label="Campo del filtro"
                onChange={e => setFilterDraft({ ...filterDraft, field: e.target.value, value: '' })}>
                <option value="">Selecciona un campo</option>{optionsFor(fields, filterDraft.field)}
              </select>
            </label>
            <fieldset style={{ margin: 0, padding: 0, border: 0, minWidth: 0 }}>
              <legend style={{ ...filterLabel, padding: 0, marginBottom: 5 }}>Condición</legend>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }}>
                {filterModes.map(([operator, label]) => <label className="omni-dashboard__filter-mode" key={operator}
                  style={{ ...btn, borderColor: operator === filterDraft.operator ? accent : border }}>
                  <input type="radio" name={filterModeName} checked={operator === filterDraft.operator} style={{ accentColor: accent }}
                    onChange={() => setFilterDraft({ ...filterDraft, operator })} />{label}
                </label>)}
              </div>
              {filterDraft.operator === 'neq' && <p style={{ margin: '6px 0 0', color: muted, fontSize: 12 }}>Los registros con el campo vacío también se incluyen.</p>}
            </fieldset>
            <div className="omni-dashboard__filter-field">
              <span style={filterLabel}>Valor</span>
              {selectedFilterField ? valueInput(filterDraft.field, filterDraft.value,
                value => setFilterDraft({ ...filterDraft, value }), 'Valor exacto') :
                <select style={field} aria-label="Valor exacto" disabled><option>Selecciona primero un campo</option></select>}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button style={canApplyFilter ? primary : btn} type="button" disabled={!canApplyFilter} onClick={applyFilter}>
                {filterIndex === undefined ? 'Añadir filtro' : 'Aplicar cambios'}
              </button>
              {filterIndex !== undefined && <button style={btn} type="button" onClick={() => setFilterDraft(emptyFilter)}>Cancelar</button>}
            </div>
          </div> : <p style={{ margin: 0, color: muted, fontSize: 12 }}>Puedes aplicar hasta {MAX_WIDGET_FILTERS} filtros.</p>}
        </section>
      </>}
      </>}
      {editorTab==='layout'&&<>
      <p style={{margin:0,fontSize:12,lineHeight:1.6,color:muted}}>Cuadrícula de escritorio · 12 columnas. En pantallas estrechas los widgets se adaptan automáticamente.</p>
      <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>
        <label style={{fontSize:12}}>Columna inicial<select style={field} value={(w.position?.x??0)+1} onChange={e=>mutate(d=>moveDashboardWidgetTo(d,w.id,Number(e.target.value)-1,w.position?.y??0))}>
          {Array.from({length:GRID_COLUMNS-w.width+1},(_,i)=>i+1).map(n=><option key={n} value={n}>{n}</option>)}</select></label>
        <label style={{fontSize:12}}>Fila inicial<select style={field} value={(w.position?.y??0)+1} onChange={e=>mutate(d=>moveDashboardWidgetTo(d,w.id,w.position?.x??0,Number(e.target.value)-1))}>
          {Array.from({length:Math.min(MAX_LAYOUT_ROWS-w.height+1,canvasBottom+12)},(_,i)=>i+1).map(n=><option key={n} value={n}>{n}</option>)}</select></label>
        <label style={{fontSize:12}}>Anchura<select style={field} value={w.width} onChange={e=>mutate(d=>resizePositionedWidget(d,w.id,Number(e.target.value),w.height))}>
          {WIDTHS.map(n=><option key={n} value={n}>{n}/12</option>)}</select></label>
        <label style={{fontSize:12}}>Altura<select style={field} value={w.height} onChange={e=>mutate(d=>resizePositionedWidget(d,w.id,w.width,Number(e.target.value)))}>
          {Array.from({length:11},(_,i)=>i+2).map(n=><option key={n} value={n}>{n} filas</option>)}</select></label>
      </div>
      <p style={{margin:0,fontSize:12,color:muted}}>Los widgets que se solapen se desplazan a una posición libre. Puedes deshacer cualquier cambio.</p>
      </>}
    </section>;
  }

  if(isStudio&&previewing&&dashboard)return <div style={{...basic,minWidth:0}}>
    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap',padding:12,borderBottom:'1px solid '+border}}>
      <div><strong style={{fontSize:13}}>Vista cliente</strong><p style={{fontSize:12,color:muted,margin:'4px 0 0'}}>Vista previa con los permisos de tu sesión actual. No guarda ni publica cambios.</p></div>
      <button type="button" style={btn} onClick={()=>setPreviewing(false)}>Volver a Studio</button>
    </div>
    <DashboardViewer previewDashboard={dashboard} embedded={embedded}/>
  </div>;

  return <div className="omni-dashboard" style={{ ...basic, background: bg, padding: embedded ? 0 : 'clamp(12px, 2vw, 26px)', minHeight: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 18 }}>
    <style>{responsiveDashboardStyles}</style>
    <header style={{display:'flex',alignItems:'flex-start',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}>
      <div style={{display:'flex',flexDirection:'column',gap:5}}>
        <h1 style={{fontSize:23,margin:0,fontWeight:650}}>{dashboard?.title??'Dashboards'}</h1>
        {(dashboard?.description||isStudio)&&<div style={{fontSize:12,color:muted}}>{dashboard?.description||'Configura los dashboards de tu workspace'}</div>}
      </div>
      <div style={{display:'flex',gap:7,flexWrap:'wrap'}}>
        <button style={btn} onClick={resetData} disabled={editing}>Actualizar datos</button>
        {isStudio&&!editing&&<button style={btn} onClick={startEdit} disabled={!dashboard||loading||busy||!!loadError}>Editar diseño</button>}
        {isStudio&&dashboard&&<button type="button" style={btn} disabled={busy||loading} onClick={()=>{clearGesture();setPreviewing(true);}}>Vista cliente</button>}
        {temporaryPeriod&&<button style={btn} onClick={()=>{setViewPeriod(undefined);setDrilldown(undefined);}}>Restablecer período</button>}
        {editing&&<>
          <button type="button" style={btn} disabled={busy||draft!.widgets.length>=MAX_WIDGETS} aria-expanded={libraryOpen} onClick={()=>{clearGesture();setLibraryOpen(v=>!v);}}>+ Widget</button>
          <button type="button" style={btn} disabled={busy||!history.past.length} onClick={()=>changeHistory('undo')}>Deshacer</button>
          <button type="button" style={btn} disabled={busy||!history.future.length} onClick={()=>changeHistory('redo')}>Rehacer</button>
          <button style={btn} onClick={()=>void cancelEdit()} disabled={busy}>Descartar</button>
          <button style={primary} onClick={()=>void save()} disabled={busy}>{busy?'Guardando…':'Guardar cambios'}</button>
        </>}
      </div>
    </header>
    {loadError&&<div role="alert" style={{...card,display:'flex',gap:12,alignItems:'center',flexWrap:'wrap',fontSize:13}}>{loadError}<button type="button" style={btn} onClick={resetData}>Reintentar</button></div>}
    {error&&<div role="alert" style={{padding:11,borderRadius:8,border:'1px solid #DC6969',color:'#D94848',fontSize:12}}>{error}</div>}
    {editing&&catalogState?.fallback&&<p role="status" style={{fontSize:12,color:muted}}>No se pudieron comprobar los permisos del catálogo. Puedes revisar la configuración, pero los datos no se consultarán hasta actualizar correctamente.</p>}
    {feedback&&<div role="status" style={{fontSize:12,color:muted}}>{feedback}</div>}
    {(isStudio||(!previewDashboard&&request.kind==='list'&&stored.length>1&&!loadError))&&<div style={{display:'flex',alignItems:'center',gap:9,flexWrap:'wrap'}}>
      <label style={{fontSize:12}}>Dashboard
        <select style={{...field,width:'auto',minWidth:170,marginLeft:8}} value={editing&&draft?draft.id:selection??''} disabled={editing||loading||busy}
          onChange={e=>{setActive(e.target.value);setDraft(null);setFeedback('');setLinkHelp(null);setPublishId(null);setExploration({dashboardId:'',filters:[]});setViewPeriod(undefined);setDrilldown(undefined);}}>
          {!stored.length&&!draft&&<option value="">Sin dashboards</option>}
          {stored.map(row=><option key={row.dashboard.id} value={row.dashboard.id}>{row.dashboard.icon} {row.dashboard.title}</option>)}
          {editing&&draft&&!stored.some(row=>row.dashboard.id===draft.id)&&<option value={draft.id}>{draft.title}</option>}
        </select>
      </label>
      {isStudio&&<>
        <button style={btn} onClick={()=>void createNew()} disabled={editing||loading||busy||!!loadError}>+ Nuevo</button>
        <button style={btn} onClick={()=>void createNew(true)} disabled={editing||!dashboard||busy||loading||!!loadError}>Duplicar</button>
        <button style={btn} onClick={()=>void archive()} disabled={editing||!selected||!selected.settingId||busy||loading||!!loadError}>Archivar</button>
        <button style={btn} onClick={downloadConfig} disabled={!dashboard}>Copiar JSON</button>
        <button style={btn} onClick={()=>void copyTemplate()} disabled={!dashboard||busy}>Copiar plantilla</button>
        {enableMigration&&<button style={btn} onClick={()=>void migrateLegacy()} disabled={busy||editing||loading}>Migrar dashboards antiguos</button>}
        {enableLinks&&<button style={primary} type="button" aria-expanded={publishId===dashboard?.id} onClick={()=>{if(dashboard){setLinkHelp(null);setImportOpen(false);setPublishId(current=>current===dashboard.id?null:dashboard.id);}}} disabled={!dashboard||editing||busy||loading||!!loadError||selected?.storage!=='dedicated'}>Publicar en menú</button>}
        {enableLinks&&<button style={btn} onClick={()=>{setPublishId(null);void copyDashboardLink();}} disabled={!dashboard||editing||busy||selected?.storage!=='dedicated'}>Copiar enlace de consulta</button>}
        <button style={btn} onClick={()=>{setPublishId(null);setImportCandidate(null);setImportOpen(v=>!v);}} disabled={editing||loading||busy||!!loadError}>Importar</button>
      </>}
    </div>}
    {isStudio&&enableLinks&&<div hidden={!showPublication} style={{display:showPublication?'contents':'none'}}>
      {/* Keep the panel in its own host element so Twenty removes its only child when Studio closes it. */}
      {showPublication&&dashboard&&<DashboardPublishPanel key={dashboard.id} dashboard={dashboard} onClose={()=>setPublishId(null)} styles={{card,field,btn,primary,muted,accent}}/>}
    </div>}
    {isStudio&&enableLinks&&linkHelp&&dashboard?.id===linkHelp.id&&!editing&&<section style={{...card,display:'flex',flexDirection:'column',gap:8}} aria-label="Acceso directo al dashboard">
      <strong style={{fontSize:13}}>Acceso directo en el menú principal</strong>
      <p style={{fontSize:12,color:muted,margin:0,lineHeight:1.6}}>
        Copia este enlace y, en la barra lateral de Twenty, utiliza Editar menú → Añadir → Enlace.
        Asigna el nombre que quieras y sitúalo en la raíz o en la carpeta que prefieras.
        Cada dashboard tiene su propio enlace y seguirá abriéndose con sus datos guardados.
      </p>
      <input aria-label="Enlace directo del dashboard" readOnly value={linkHelp.url}
        style={{...field,fontSize:11}}/>
      <div><button style={primary} onClick={()=>void copyDashboardLink()}>Copiar enlace de este dashboard</button></div>
    </section>}
    {isStudio&&importOpen&&!editing&&(importCandidate?<DashboardTemplateReview key={importCandidate.id} dashboard={importCandidate} catalog={catalogState&&!catalogState.fallback?catalogState.catalog:null} onChange={setImportCandidate} onConfirm={confirmImport} onCancel={()=>setImportCandidate(null)} onRetry={resetData} styles={{card,field,btn,primary,muted}}/>:<section style={{...card,display:'grid',gap:10}}><strong style={{fontSize:14}}>Importar dashboard o plantilla</strong>
      {/* Keep one excess character so the browser cannot truncate an oversized paste into an accepted import. */}
      <label style={{fontSize:12}}>Configuración JSON<textarea aria-label="Configuración JSON" value={importJson} onChange={e=>setImportJson(e.target.value)} maxLength={MAX_DASHBOARD_IMPORT_LENGTH+1} style={{...field,minHeight:110,marginTop:5}} placeholder="Pega el JSON exportado"/></label>
      {importJson.length>MAX_DASHBOARD_IMPORT_LENGTH&&<p role="alert">La copia supera el límite de {MAX_DASHBOARD_IMPORT_LENGTH.toLocaleString('es-ES')} caracteres. Pega una exportación con menos sangría.</p>}
      <p style={{fontSize:12,color:muted,margin:0}}>Se creará una copia. Primero revisaremos los campos y objetos del workspace.</p>
      <div><button style={primary} disabled={!importJson.trim()||importJson.length>MAX_DASHBOARD_IMPORT_LENGTH} onClick={importConfig}>Revisar plantilla</button></div>
    </section>)}
    {loading&&<p role="status" style={{fontSize:12,color:muted}}>Cargando dashboards…</p>}
    {linkedUnavailable&&<section style={card} role="status">
      <h2 style={{fontSize:17,marginTop:0}}>Dashboard no disponible</h2>
      <p style={{fontSize:13,color:muted}}>El enlace no es válido, el dashboard se ha archivado o no tienes acceso a él.</p>
    </section>}
    {!loading&&!loadError&&!dashboard&&!linkedUnavailable&&<section style={card}>
      <h2 style={{fontSize:17,marginTop:0}}>{isStudio?'Empieza con tu primer dashboard':'No hay dashboards disponibles'}</h2>
      <p style={{fontSize:13,color:muted}}>{isStudio?'Crea un panel vacío o utiliza una plantilla con métricas de conversaciones, automatización, canales y calidad.':'Cuando haya un dashboard disponible para tu usuario, aparecerá aquí.'}</p>
      {isStudio&&<button type="button" style={primary} disabled={busy} onClick={()=>{if(!isStudio||busy)return;const initial=defaultDashboard();setDraft(initial);setActive(initial.id);setEditing(true);}}>
        Crear visión general
      </button>}
    </section>}
    {dashboard&&<section style={{...card,padding:14,display:'flex',flexWrap:'wrap',gap:14,alignItems:'end'}}>
      <label style={{fontSize:12}}>Período
        <select style={{...field,minWidth:172,marginTop:4}} value={queryPeriod.key} onChange={e=>changePeriod(periodFrom({key:e.target.value,start:queryPeriod.start,end:queryPeriod.end}))}>{PERIOD_KEYS.map(k=><option key={k} value={k}>{PERIOD_LABELS[k]}</option>)}</select>
      </label>
      {queryPeriod.key==='custom'&&<>
        <label style={{fontSize:12}}>Desde<input type="date" style={{...field,marginTop:4}} value={queryPeriod.start??''} onChange={e=>changePeriod({key:'custom',start:e.target.value,end:queryPeriod.end})}/></label>
        <label style={{fontSize:12}}>Hasta<input type="date" style={{...field,marginTop:4}} value={queryPeriod.end??''} min={queryPeriod.start} onChange={e=>changePeriod({key:'custom',start:queryPeriod.start,end:e.target.value})}/></label>
      </>}
      {editing&&<div style={{display:'flex',gap:8,flexWrap:'wrap',flex:'1 1 420px'}}>
        <label style={{fontSize:12,flex:'1 1 170px'}}>Título<input value={dashboard.title} maxLength={90} style={{...field,marginTop:4}} onChange={e=>mutate(d=>({...d,title:e.target.value}))}/></label>
        <label style={{fontSize:12,flex:'2 1 240px'}}>Descripción<input value={dashboard.description} maxLength={240} style={{...field,marginTop:4}} onChange={e=>mutate(d=>({...d,description:e.target.value}))}/></label>
        <label style={{fontSize:12,display:'flex',alignItems:'center',gap:7}}><input type="checkbox" checked={dashboard.isDefault} onChange={e=>mutate(d=>({...d,isDefault:e.target.checked}))}/>Panel predeterminado</label>
      </div>}
    </section>}
    {!editing&&dashboard&&<ExplorationBar key={dashboard.id} dashboard={dashboard} catalog={catalog} filters={sessionFilters} theme={panelTheme} disabled={!canExplore} onApply={applyExploration} onRemove={index=>{setExploration({dashboardId:dashboard.id,filters:sessionFilters.filter((_,i)=>i!==index)});setDrilldown(undefined);}} onClear={clearExploration}/>}
    {canExplore&&drilldown&&drilldown.dashboardId===dashboard?.id&&catalog.has(drilldown.widget.source)&&<RecordExplorer key={JSON.stringify(drilldown)} request={drilldown} source={catalog.get(drilldown.widget.source)!} theme={panelTheme} onClose={()=>setDrilldown(undefined)}/>}
    {editing&&dashboard&&<div role="status" style={{fontSize:12,color:muted,margin:'-4px 0 0'}}>{dirty?'Cambios sin guardar':'Sin cambios pendientes'} · {dashboard.widgets.length}/{MAX_WIDGETS} widgets. Mueve con el asa o las flechas; ajusta las coordenadas desde el inspector.{ghost?.position?' Destino: columna '+(ghost.position.x+1)+', fila '+(ghost.position.y+1)+'.':''}</div>}
    {editing&&libraryOpen&&<section style={{...card,display:'grid',gap:12}} aria-label="Biblioteca de widgets">
      <div style={{display:'flex',justifyContent:'space-between',gap:8}}><strong style={{fontSize:14}}>Añadir un widget</strong><button type="button" style={btn} onClick={()=>setLibraryOpen(false)}>Cerrar</button></div>
      <div className="omni-dashboard__library" role="group" aria-label="Tipo de widget">
        {KINDS.map(kind=><button type="button" key={kind} aria-pressed={kind===addKind} style={{...btn,borderColor:kind===addKind?accent:border,background:kind===addKind?bg:surface,textAlign:'left',minHeight:44}} onClick={()=>setAddKind(kind)}>{WIDGET_LABELS[kind]}</button>)}
      </div>
      {addKind!=='text'&&addKind!=='shortcut'&&<label style={{fontSize:12}}>Objeto de Twenty<select style={field} aria-label="Objeto de Twenty" value={addSourceKey} disabled={!catalogState||catalogState.fallback||!availableSources.length} onChange={e=>setAddSource(e.target.value)}>
        {!catalogState||catalogState.fallback||!availableSources.length?<option value={addSourceKey}>{catalogState?'Sin objetos disponibles':'Cargando objetos…'}</option>:availableSources.map(source=><option key={source.key} value={source.key}>{source.label}</option>)}
      </select></label>}
      <div><button style={primary} disabled={busy||dashboard!.widgets.length>=MAX_WIDGETS||(addKind!=='text'&&addKind!=='shortcut'&&(!catalogState||catalogState.fallback||!addSourceKey))} onClick={addWidget}>Añadir {WIDGET_LABELS[addKind]}</button></div>
    </section>}
    {dashboard&&<div style={{display:'flex',gap:15,alignItems:'flex-start',flexWrap:'wrap'}}>
      <div className="omni-dashboard__canvas">
        <div ref={gridRef} className="omni-dashboard__grid"
          style={{display:'grid',position:'relative',gridTemplateColumns:'repeat(var(--omni-dashboard-columns, 12), minmax(0, 1fr))',gridAutoRows:'var(--omni-dashboard-auto-rows, 48px)',gap:GRID_GAP,alignItems:'stretch'}}
          onPointerLeave={()=>clearGesture()}
          onPointerMove={e=>trackGesture(e.clientX,e.clientY,e.pointerId)}
          onPointerUp={e=>{trackGesture(e.clientX,e.clientY,e.pointerId);finishGesture(e.pointerId);}}
          onPointerCancel={()=>clearGesture()}
          onKeyDown={e=>{if(e.key==='Escape'&&gesture.current){e.preventDefault();clearGesture();}}}>
          {canvasWidgets.map(w=>{const appearance=normalizeAppearance(w.appearance);return <section key={w.id} className="omni-dashboard__widget" data-wide={w.width>=8}
            style={{...card,background:appearance.background||surface,color:appearance.foreground||fg,borderColor:appearance.borderColor||border,borderRadius:appearance.radius,padding:appearance.padding,
              gridColumn:'var(--omni-dashboard-column, '+(w.position!.x+1)+' / span '+w.width+')',gridRow:'var(--omni-dashboard-row, '+(w.position!.y+1)+' / span '+w.height+')',
              ['--omni-dashboard-widget-height' as string]:Math.max(w.height*GRID_ROW_HEIGHT,120)+'px',
              minWidth:0,minHeight:'var(--omni-dashboard-min-height, 0px)',position:'relative',overflow:'auto',
              outline:gesturePreview?.targetId===w.id?'2px dashed '+accent:editingWidget===w.id&&editing?'2px solid '+accent:'none',
              opacity:gestureId===w.id?.65:1,
            }} onPointerEnter={e=>targetGesture(w,e.pointerId)} onPointerUp={e=>targetGesture(w,e.pointerId)}>
            <div className="omni-dashboard__widget-header" style={{marginBottom:12}}>
              {editing&&<button type="button" className="omni-dashboard__handle" style={{...btn,padding:'6px 8px',cursor:'grab'}} disabled={busy}
                aria-label={'Mover '+w.title+'. Usa las flechas para posicionarlo.'} title="Mover widget"
                onPointerDown={e=>startGesture(e,w.id,'move')}
                onClick={()=>selectWidget(w.id)}
                onKeyDown={e=>{if(moveByKeyboard(w.id,e.key))e.preventDefault();}}>
                <svg width="12" height="16" viewBox="0 0 12 16" fill="currentColor" aria-hidden="true">{[3,8,13].flatMap(y=>[3,9].map(x=><circle key={x+'-'+y} cx={x} cy={y} r="1.5"/>))}</svg>
              </button>}
              <div onClick={editing?()=>selectWidget(w.id):undefined} style={{fontSize:appearance.titleSize,fontWeight:650,flex:'1 1 70px',minWidth:0,overflowWrap:'anywhere',textAlign:appearance.alignment,cursor:editing?'pointer':'default'}}>{(appearance.showTitle||editing)&&w.title}{appearance.subtitle&&<div style={{fontSize:11,fontWeight:400,marginTop:4,color:appearance.foreground||muted}}>{appearance.subtitle}</div>}</div>
              {canExplore&&w.kind!=='text'&&w.kind!=='shortcut'&&!widgetDataMessage(effectiveWidgets.find(item=>item.id===w.id)??w,catalog.get(w.source))&&<button type="button" style={{...btn,padding:'5px 8px',minHeight:26}} onClick={()=>openRecords(effectiveWidgets.find(item=>item.id===w.id)??w)} aria-label={'Ver registros de '+w.title}>Registros</button>}
              {editing&&<div style={{display:'flex',gap:3,alignItems:'center',flexShrink:0,marginLeft:'auto'}}>
                <button style={{...btn,padding:'3px 7px'}} title="Configurar" aria-label={'Configurar '+w.title}
                  onPointerDown={e=>e.stopPropagation()}
                  onClick={()=>selectWidget(w.id,'data')}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.86 2.86-.06-.06A1.7 1.7 0 0 0 15 19.4V21H9v-1.6a1.7 1.7 0 0 0-1.88-.34l-.06.06L4.2 16.26l.06-.06A1.7 1.7 0 0 0 4.6 14.3H3v-4.6h1.6a1.7 1.7 0 0 0-.34-1.88L4.2 7.76 7.06 4.9l.06.06A1.7 1.7 0 0 0 9 4.6V3h6v1.6a1.7 1.7 0 0 0 1.88.34l.06-.06 2.86 2.86-.06.06A1.7 1.7 0 0 0 19.4 9.7H21v4.6h-1.6z"/></svg>
                </button>
                <button type="button" style={{...btn,padding:'3px 7px'}} title="Duplicar" aria-label={'Duplicar '+w.title} disabled={dashboard.widgets.length>=MAX_WIDGETS} onPointerDown={e=>e.stopPropagation()} onClick={()=>{const copy={...w,id:newId(),position:undefined,title:(w.title+' (copia)').slice(0,90)};mutate(d=>({...d,widgets:[...d.widgets,copy]}));selectWidget(copy.id);}}>⧉</button>
                <button style={{...btn,padding:'3px 7px'}} title="Eliminar" aria-label={'Eliminar '+w.title}
                  onPointerDown={e=>e.stopPropagation()}
                  onClick={()=>mutate(d=>({...d,widgets:d.widgets.filter(row=>row.id!==w.id)}))}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 7h16M10 11v7m4-7v7M6 7l1 14h10l1-14M9 7V4h6v3"/></svg>
                </button>
              </div>}
            </div>
            {renderChart(w)}
            {editing&&<button type="button" title="Cambiar tamaño" aria-label={'Redimensionar '+w.title+'. También disponible en Posición.'}
              className="omni-dashboard__handle" disabled={busy}
              style={{...btn,position:'sticky',bottom:0,float:'right',padding:'5px 7px',cursor:'nwse-resize',color:muted}}
              onPointerDown={e=>startGesture(e,w.id,'resize')} onClick={()=>selectWidget(w.id,'layout')}>
              <svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
                <path d="M12 4L4 12M12 8L8 12M12 12h-1"/>
              </svg>
            </button>}
          </section>;})}
          {editing&&ghost?.position&&<div className="omni-dashboard__ghost" aria-hidden="true" style={{
            gridColumn:(ghost.position.x+1)+' / span '+ghost.width,gridRow:(ghost.position.y+1)+' / span '+ghost.height,
            minHeight:0,border:'2px dashed '+accent,borderRadius:10,background:accent+'18',pointerEvents:'none',zIndex:2,
          }}/>}
        </div>
      </div>
      {editing&&<aside className="omni-dashboard__widget-editor" aria-label="Inspector de widgets">{widget?widgetEditor(widget):<section style={{...card,display:'grid',gap:8}}><strong style={{fontSize:14}}>Inspector</strong><p style={{margin:0,fontSize:12,lineHeight:1.6,color:muted}}>Selecciona un widget para configurar sus datos, estilo o posición.</p></section>}</aside>}
    </div>}
    {dashboard&&!dashboard.widgets.length&&<p role="status" style={{fontSize:13,color:muted}}>{isStudio?'Añade widgets para configurar este dashboard.':'Este dashboard todavía no tiene contenido.'}</p>}
    {isStudio&&dashboard&&<p style={{fontSize:11,color:muted}}>Períodos calculados en la zona horaria del navegador. Las consultas compatibles se calculan en Twenty; las restantes tienen un límite de 3.000 registros y no se muestran si están incompletas.</p>}
  </div>;
}
