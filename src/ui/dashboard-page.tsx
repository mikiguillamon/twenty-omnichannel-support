import { DashboardIcon } from './dashboard-icon.tsx';
import { dashboardStyles } from './dashboard-styles.ts';
import { ExplorationBar } from './dashboard-exploration-panel.tsx';
import { activeViewPeriod, mergeExplorationFilters, withExploration, type ExplorationState, type ViewPeriod } from '../lib/dashboard-exploration.ts';
import { changeWidgetGrouping, changeWidgetSource, createWidgetDraft, referenceDates } from '../lib/dashboard-widget-draft.ts';
import { WidgetGallery, widgetTypes } from './dashboard-widget-gallery.tsx';
import { AnalysisEditor, AppearanceEditor } from './dashboard-analysis-editor.tsx';
import { DashboardLinkListEditor } from './dashboard-link-list-editor.tsx';
import { DashboardTemplateReview } from './dashboard-template-review.tsx';
import { DashboardConfirmation } from './dashboard-confirmation.tsx';
import { DashboardPublishPanel } from './dashboard-publish-panel.tsx';
import { DashboardCanvasControls } from './dashboard-canvas-controls.tsx';
import { canvasOrder, stepCanvasWidget, canvasActionAtCell, previewCanvasDrag, GRID_ROW_HEIGHT, GRID_GAP, type CanvasAction } from '../lib/dashboard-canvas.ts';
import { exportDashboardTemplate, inspectDashboardTemplate, isDashboardTemplateBlocker } from '../lib/dashboard-template.ts';
import { defaultAnalysisQuery, defaultAppearance, normalizeAppearance, safeDashboardUrl } from '../lib/dashboard-advanced-config.ts';
import { validateAnalysis } from '../lib/dashboard-advanced-analytics.ts';
import { createNativePlan, type NativePlan, type NativeDashboardResult } from '../lib/dashboard-native-analytics.ts';
import { Fragment, useEffect, useId, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { copyToClipboard, useColorScheme, useLocation, useUserId } from 'twenty-sdk/front-component';
import { IDS } from '../constants/ids.ts';
import {
  WIDGET_LABELS, PERIOD_LABELS, MAX_DASHBOARDS, MAX_WIDGETS, MAX_WIDGET_FILTERS,
  createDashboard, dashboardLinkListProblem, defaultDashboard, isDataWidget, makeDashboardLink, newId, normalizeDashboard, periodFrom,
  layoutDashboard, resizePositionedWidget, createDraftHistory, applyDraftChange, undoDraft, redoDraft, GRID_COLUMNS, MAX_LAYOUT_ROWS,
  type Source, type WidgetKind, type Dashboard, type DashboardWidget, type DashboardFilter, type Period, type StoredDashboard,
} from '../lib/dashboard-model.ts';
import { loadDashboards, persistDashboard, previousDefaultDashboards, saveDashboardWithDefaults, removeDashboard, migrateLegacyDashboards, importDashboard, exportDashboard, MAX_DASHBOARD_IMPORT_LENGTH } from '../lib/dashboard-store.ts';
import { dashboardValues, fetchWorkspaceDataset, workspaceWidgetFields, type Dataset } from '../lib/dashboard-analytics.ts';
import {
  builtinDashboardCatalog, displayDashboardValue, fieldLabel, fieldOptions, loadDashboardCatalog,
  type DashboardCatalog, type DashboardField, type DashboardSource,
} from '../lib/dashboard-metadata.ts';
import { readDashboardRequest, resolveDashboardSelection, getDashboardLink } from '../lib/dashboard-links.ts';
import { findStandalonePageLayoutId } from '../lib/admin-navigation.ts';
import { canManageDashboardDefinitions } from '../lib/dashboard-access.ts';
import { DashboardVisualization } from '../front-components/dashboard-visualization.tsx';


const NO_FILTERS: ExplorationState['filters'] = [];
const DEFAULT_PERIOD: Period = {key:'30d'};
const PERIOD_KEYS=Object.keys(PERIOD_LABELS) as Period['key'][];
const NUMERIC=['sum','avg','min','max','distinct'];
const CALCULATIONS: Record<DashboardWidget['aggregation'], string> = {
  count: 'Contar registros', ratio: 'Porcentaje de registros', distinct: 'Valores únicos',
  sum: 'Suma', avg: 'Promedio', min: 'Mínimo', max: 'Máximo',
};
const WIDTHS=Array.from({length:10},(_,i)=>i+3);
type GridGesture={id:string;pointerId:number;mode:CanvasAction;base:Dashboard;startX:number;startY:number;width:number;captured:boolean};
type GesturePreview={id:string;layout:Dashboard};
const confirmationCopy = {
  discard: {title:'¿Descartar cambios?',description:'Se perderán los cambios del borrador que todavía no has guardado.',confirmLabel:'Descartar',cancelLabel:'Seguir editando'},
  archive: {title:'¿Archivar este dashboard?',description:'El dashboard dejará de mostrarse. Sus datos se conservarán. Retira antes los accesos del menú que ya no necesites.',confirmLabel:'Archivar',cancelLabel:'Cancelar'},
  template: {title:'¿Copiar plantilla portable?',description:'La copia incluye títulos, etiquetas y textos. Revisa su contenido antes de compartirla. Los filtros, valores de porcentaje y enlaces se omiten.',confirmLabel:'Copiar plantilla',cancelLabel:'Cancelar'},
} as const;
type DashboardConfirmationAction = keyof typeof confirmationCopy;
type SourceResult = { signature: string; data?: Dataset; error?: string };
type NativeResult = { signature: string; result?: NativeDashboardResult; fallback?: boolean; error?: string };
type FilterDraft = DashboardFilter & { index?: number };
const emptyFilter: FilterDraft = { field: '', operator: 'eq', value: '' };
const filterModes = [['eq', 'Incluir'], ['neq', 'Excluir']] as const;
const filterConditions = {
  array: { eq: 'Incluye', neq: 'No incluye' },
  scalar: { eq: 'Es igual a', neq: 'Es distinto de' },
};

function widgetDataMessage(widget: DashboardWidget, source: DashboardSource | undefined): string | undefined {
  if (!isDataWidget(widget.kind)) return undefined;
  if (!source || workspaceWidgetFields(widget).some(key => !source.fields.has(key))) {
    return 'El objeto o alguno de sus campos ya no está disponible para tu usuario.';
  }
  if (widget.kind === 'line' || widget.kind === 'area' || widget.kind === 'hour' || widget.dateField) {
    if (!referenceDates([...source.fields.values()], widget.kind).some(field => field.key === widget.dateField)) {
      return widget.kind === 'hour' ? 'Selecciona un campo de fecha y hora.' : 'Selecciona un campo de fecha de referencia.';
    }
  }
  if (widget.kind === 'analysis') return validateAnalysis(widget.query??defaultAnalysisQuery(),source);
  if (widget.kind === 'answers') return widget.groupBy ? undefined : 'Selecciona el campo cuyas respuestas quieres mostrar.';
  if (widget.aggregation === 'ratio' && (!widget.ratioField || !widget.ratioValue)) return 'Selecciona el campo y el valor del porcentaje.';
  if (widget.aggregation === 'distinct' && !widget.valueField) return 'Selecciona un campo para contar sus valores únicos.';
  if (NUMERIC.includes(widget.aggregation) && widget.aggregation !== 'distinct' && !['number','rating'].includes(source.fields.get(widget.valueField)?.kind??'')) {
    return 'Selecciona un campo numérico para este cálculo.';
  }
  return undefined;
}

function widgetLinkProblem(widget:DashboardWidget):string|undefined {
  if(widget.kind==='links')return dashboardLinkListProblem(widget.links);
  if(widget.kind==='shortcut'&&widget.url.trim()&&!safeDashboardUrl(widget.url))
    return 'Usa una URL HTTPS o una ruta interna de Twenty.';
}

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
  const observedGridWidth=useRef(0);
  const suppressClick=useRef<{id:string;until:number}|null>(null);
  const [canvasControls,setCanvasControls]=useState<{id:string;mode:CanvasAction}|null>(null);
  const gesture=useRef<GridGesture|null>(null);
  const pendingGesture=useRef<GesturePreview|null>(null);
  const [gesturePreview,setGesturePreview]=useState<GesturePreview|null>(null);
  const [libraryOpen,setLibraryOpen]=useState(false);
  const [stored,setStored]=useState<StoredDashboard[]>([]);
  const [active,setActive]=useState('');
  const [history,setHistory]=useState(()=>createDraftHistory(null));
  const draft=history.present;
  function setDraft(value:Dashboard|null){setHistory(createDraftHistory(value));}
  const [editing,setEditing]=useState(false);
  const [widgetSession,setWidgetSession]=useState<{widget:DashboardWidget;adding:boolean}|null>(null);
  const editingWidget=widgetSession?.widget.id??null;
  const widgetTitleRefs=useRef(new Map<string,HTMLButtonElement>());
  const handleRefs=useRef(new Map<string,HTMLButtonElement>());
  const keyboardHandle=useRef<string|null>(null);
  useEffect(()=>{
    const key=keyboardHandle.current;
    keyboardHandle.current=null;
    if(key)handleRefs.current.get(key)?.focus?.({preventScroll:true});
  },[draft]);
  function bindHandle(id:string,mode:CanvasAction,node:HTMLButtonElement|null){
    const key=mode+':'+id;
    if(node)handleRefs.current.set(key,node);
    else handleRefs.current.delete(key);
  }
  const inspectorHeading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    if(editingWidget)inspectorHeading.current?.focus?.();
  },[editingWidget]);
  function closeInspector(){
    returnWidgetFocus.current=editingWidget;
    setWidgetSession(null);
    setError('');
  }
  const returnWidgetFocus=useRef<string|null>(null);
  const addButton=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(editingWidget||!returnWidgetFocus.current)return;
    const target=widgetTitleRefs.current.get(returnWidgetFocus.current)??addButton.current;
    returnWidgetFocus.current=null;
    target?.focus?.({preventScroll:true});
  },[editingWidget]);
  const [editorTab,setEditorTab]=useState<'data'|'appearance'|'layout'>('data');
  const [mobilePanel,setMobilePanel]=useState<'fields'|'preview'>('fields');
  const [compactPreview,setCompactPreview]=useState(false);
  const [loading,setLoading]=useState(!previewDashboard);
  const [loadError,setLoadError]=useState('');
  const [previewing,setPreviewing]=useState(false);
  const [confirmation,setConfirmation]=useState<{action:DashboardConfirmationAction;id:string}|null>(null);
  const commandButton=useRef<HTMLButtonElement>(null);
  const restoreCommandFocus=useRef(false);
  useEffect(()=>{
    if(!confirmation&&restoreCommandFocus.current){
      restoreCommandFocus.current=false;
      commandButton.current?.focus?.();
    }
  },[confirmation]);
  useEffect(()=>{
    const node=gridRef.current;
    observedGridWidth.current=0;
    if(!editing||previewing||confirmation||editingWidget||libraryOpen||!node||typeof ResizeObserver==='undefined')return;
    let active=true;
    const observer=new ResizeObserver(entries=>{
      if(active&&entries[0])observedGridWidth.current=entries[0].contentRect.width;
    });
    observer.observe(node);
    return ()=>{active=false;observer.disconnect();};
  },[editing,previewing,confirmation,editingWidget,libraryOpen]);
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
  const [toolsOpen,setToolsOpen]=useState(false);
  const [addSource,setAddSource]=useState<Source>('');
  const [exploration,setExploration]=useState<ExplorationState>({dashboardId:'',filters:[]});
  const [viewPeriod,setViewPeriod]=useState<ViewPeriod>();
  const [viewComparison,setViewComparison]=useState<{dashboardId:string;enabled:boolean}>();

  const [filterDraft, setFilterDraft] = useState<FilterDraft>(emptyFilter);
  const filterModeName = useId();

  const bg=dark?'#1B222B':'#F4F6F9';
  const surface=dark?'#222B36':'#FFFFFF';
  const fg=dark?'#EDF2F8':'#18283B';
  const muted=dark?'#ACB9CB':'#52647A';
  const border=dark?'#3A4758':'#DDE4ED';
  const accent='#2E559C';
  const basic={fontFamily:'inherit',color:fg};
  const btn={...basic,background:surface,border:'1px solid '+border,borderRadius:7,padding:'8px 11px',minHeight:34,fontSize:12,fontWeight:550,cursor:'pointer',boxSizing:'border-box' as const};
  const primary={...btn,background:accent,borderColor:accent,color:'#FFFFFF'};
  const field={...btn,width:'100%',boxSizing:'border-box' as const,fontSize:13,padding:'9px 10px',cursor:'auto'};
  const card={background:surface,border:'1px solid '+border,borderRadius:14,padding:16,boxSizing:'border-box' as const};
  const selection=resolveDashboardSelection(stored.map(row=>row.dashboard.id),request,active);
  const selected=stored.find(d=>d.dashboard.id===selection)??null;
  const dashboard=previewDashboard??(isStudio?draft??selected?.dashboard??null:loading||loadError?null:selected?.dashboard??null);
  const showPublication=Boolean(isStudio&&enableLinks&&dashboard&&selected?.storage==='dedicated'&&!editing&&!loading&&!loadError&&publishId===dashboard.id);
  const linkedUnavailable=!isStudio&&!previewDashboard&&request.kind!=='list'&&!dashboard&&!loading&&!loadError;
  const widget=widgetSession?.widget??null;
  const linkProblem=widget?widgetLinkProblem(widget):undefined;
  const canvas=useMemo(()=>dashboard?layoutDashboard(dashboard):null,[dashboard]);
  const canvasWidgets=useMemo(()=>canvas?canvasOrder(canvas.widgets):[],[canvas]);
  const canvasBottom=canvasWidgets.reduce((bottom,w)=>Math.max(bottom,w.position!.y+w.height),0);
  const dirty=Boolean(editing&&draft&&(history.initial!==draft||!stored.some(row=>row.dashboard.id===draft.id)||previousDefaultDashboards(draft,stored).length>0));
  const pendingPositions=gesturePreview?new Map(gesturePreview.layout.widgets.map(item=>[item.id,item])):undefined;
  const positionTool=canvasWidgets.find(item=>item.id===canvasControls?.id);
  const catalog = catalogState?.catalog ?? builtinDashboardCatalog;
  const availableSources = useMemo(()=>[...catalog.values()].sort((a,b) => a.label.localeCompare(b.label, 'es')),[catalog]);
  const dashboardSource = dashboard?.widgets.find(item => isDataWidget(item.kind) && catalog.has(item.source))?.source;
  const addSourceKey = [addSource, dashboardSource, 'supportCases'].find(key => key && catalog.has(key)) ?? availableSources[0]?.key ?? '';
  const sessionFilters=!editing&&exploration.dashboardId===dashboard?.id?exploration.filters:NO_FILTERS;
  const temporaryPeriod=activeViewPeriod(dashboard,viewPeriod,editing);
  const queryPeriod:Period=temporaryPeriod?.period??dashboard?.period??DEFAULT_PERIOD;
  const comparisons=(!editing&&viewComparison?.dashboardId===dashboard?.id)?viewComparison?.enabled:undefined;
  const comparable=dashboard?.widgets.filter(item=>item.dateField
    &&['kpi','line','area','hour','bar','table','donut'].includes(item.kind)
    &&(item.periodOverride??queryPeriod).key!=='all')??[];
  const anyComparison=comparisons??comparable.some(item=>item.compare);
  const effectiveWidgets=useMemo(()=>(previewing?[]:widget?[widget]:dashboard?.widgets??[]).map(item=>{
    const filtered=withExploration(item,sessionFilters);
    if(comparisons===undefined||!item.dateField||!isDataWidget(item.kind)||item.kind==='analysis'||item.kind==='answers')return filtered;
    return item.compare===comparisons?filtered:{...filtered,compare:comparisons};
  }),[previewing,widget,dashboard?.widgets,sessionFilters,comparisons]);
  const canExplore=Boolean(catalogState&&!catalogState.fallback&&!editing);
  const panelTheme={button:btn,field,muted};
  const chartActions=useMemo(()=>{
    const actions=new Map<Source,{filter:(filters:DashboardFilter[])=>void}>();
    if(canExplore&&dashboard)for(const source of new Set(dashboard.widgets.filter(item=>isDataWidget(item.kind)).map(item=>item.source))){
      actions.set(source,{filter:filters=>{applyExploration(source,filters);}});
    }
    return actions;
  },[canExplore,catalog,dashboard,sessionFilters]);
  const nativePlans=useMemo(()=>{
    const plans=new Map<string,NativePlan>();
    if(catalogState&&!catalogState.fallback)for(const item of effectiveWidgets){
      if(!isDataWidget(item.kind))continue;
      const source=catalogState.catalog.get(item.source);
      if(!source||widgetDataMessage(item,source))continue;
      const plan=createNativePlan(source,item,queryPeriod as Period);
      if(plan)plans.set(item.id,plan);
    }
    return plans;
  },[catalogState,effectiveWidgets,queryPeriod]);
  const nativeSignature=useMemo(()=>JSON.stringify([...nativePlans].map(([id,plan])=>[id,plan.signature])),[nativePlans]);
  const queries=useMemo(()=>{
    const fieldsBySource = new Map<Source, Set<string>>();
    for (const item of effectiveWidgets) {
      if (!catalogState || catalogState.fallback || !isDataWidget(item.kind)) continue;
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
    return [...fieldsBySource].map(([source,keys]) => {
      const fields = [...keys].sort();
      return { source, fields, signature: JSON.stringify(fields) };
    });
  },[effectiveWidgets,catalogState,catalog,nativePlans,nativeResults,editingWidget,filterDraft.field]);
  const sourceSignature = useMemo(()=>JSON.stringify(queries.map(({source,signature}) => [source,signature]).sort()),[queries]);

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

  function clearExploration(){setExploration({dashboardId:dashboard?.id??'',filters:[]});}
  function applyExploration(source:string,filters:DashboardFilter[]):boolean{
    if(!canExplore||!dashboard)return false;
    try{const next=mergeExplorationFilters(sessionFilters,source,filters,catalog,dashboard);setExploration({dashboardId:dashboard.id,filters:next});setError('');return true;}
    catch{setError('No se pudo aplicar el filtro. Comprueba los campos disponibles y el máximo de ocho filtros.');return false;}
  }
  function changePeriod(period:Period){
    if(!dashboard)return;
    if(editing)mutate(d=>({...d,period}));else setViewPeriod({dashboardId:dashboard.id,period});
  }

  function startEdit(){
    if(!isStudio||!dashboard||busy)return;
    clearExploration();setViewPeriod(undefined);setPublishId(null);
    setToolsOpen(false);setAddSource('');setDraft(dashboard);
    setEditing(true);setWidgetSession(null);setLibraryOpen(false);setFeedback('');setError('');
  }
  function closeDraft(){
    clearGesture();
    setToolsOpen(false);setDraft(null);setEditing(false);setWidgetSession(null);setLibraryOpen(false);setError('');
  }
  function cancelEdit(){
    if(!isStudio||!draft||busy)return;
    if(dirty)setConfirmation({action:'discard',id:draft.id});
    else closeDraft();
  }
  function cancelConfirmation(){
    restoreCommandFocus.current=true;
    setConfirmation(null);
  }
  function confirmCommand(){
    if(!isStudio||!confirmation||dashboard?.id!==confirmation.id||busy)return;
    const {action}=confirmation;
    setConfirmation(null);
    if(action==='discard')closeDraft();
    else if(action==='archive')void archive();
    else void copyTemplate();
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
  function selectWidget(id:string,tab:'data'|'appearance'|'layout'='data'){
    const selected=draft?.widgets.find(item=>item.id===id);
    if(!editing||busy||!selected)return;
    clearGesture();setToolsOpen(false);setLibraryOpen(false);setFilterDraft(emptyFilter);setEditorTab(tab);setMobilePanel('fields');
    setCompactPreview(false);setWidgetSession({widget:selected,adding:false});
  }
  function changeWidget(id:string,update:(w:DashboardWidget)=>DashboardWidget){
    setWidgetSession(session=>session?.widget.id===id?{...session,widget:update(session.widget)}:session);
  }
  function modifyWidget(id:string,partial:Partial<DashboardWidget>){
    changeWidget(id,w=>({...w,...partial}));
  }
  function applyWidget(){
    if(!widgetSession||!widget||!widget.title.trim()||busy||linkProblem)return;
    const placed={...widget,title:widget.title.trim()};
    if(widgetSession.adding){
      mutate(d=>d.widgets.length>=MAX_WIDGETS?d:{...d,widgets:[...d.widgets,placed]});
    }else{
      mutate(d=>layoutDashboard({...d,widgets:d.widgets.map(item=>item.id===placed.id?placed:item)},placed.id));
    }
    closeInspector();
  }
  function clearGesture(){
    gesture.current=null;pendingGesture.current=null;setGesturePreview(null);setCanvasControls(null);
  }
  function startGesture(event:ReactPointerEvent<HTMLButtonElement>,id:string,mode:CanvasAction){
    if(!isStudio||!editing||!draft||busy||gesture.current||event.button!==0||!Number.isFinite(event.clientX)||!Number.isFinite(event.clientY))return;
    let width=observedGridWidth.current;
    if(!(width>0)){
      // ResizeObserver is asynchronous in Twenty. Some hosts also expose the cached offset width.
      try{width=Number(gridRef.current?.offsetWidth);}catch{width=0;}
    }
    if(!Number.isFinite(width)||width<=520)return;
    setCanvasControls(null);
    const current:GridGesture={id,pointerId:event.pointerId,mode,base:draft,startX:event.clientX,startY:event.clientY,width,captured:false};
    gesture.current=current;
    try{
      const capture=event.currentTarget.setPointerCapture(event.pointerId);
      current.captured=true;
      void Promise.resolve(capture).catch(()=>{current.captured=false;});
    }catch{/* The gesture can still finish inside the canvas without pointer capture. */}
  }
  function trackGesture(x:number,y:number,pointerId:number){
    const current=gesture.current;
    if(!current||current.pointerId!==pointerId)return;
    const layout=previewCanvasDrag(current.base,current.id,current.mode,x-current.startX,y-current.startY,current.width);
    const previous=pendingGesture.current;
    if(layout===current.base){
      if(previous){pendingGesture.current=null;setGesturePreview(null);}
      return;
    }
    const before=previous?.layout.widgets.find(w=>w.id===current.id),after=layout.widgets.find(w=>w.id===current.id);
    if(before&&after&&before.position?.x===after.position?.x&&before.position?.y===after.position?.y&&before.width===after.width&&before.height===after.height)return;
    const next={id:current.id,layout};
    pendingGesture.current=next;setGesturePreview(next);
  }
  function finishGesture(pointerId:number){
    const current=gesture.current;
    if(!current||current.pointerId!==pointerId)return;
    const next=pendingGesture.current?.layout;
    clearGesture();
    if(next){
      suppressClick.current={id:current.id,until:Date.now()+500};
      mutate(d=>d===current.base?next:d);
    }
  }
  function openCanvasControls(id:string,mode:CanvasAction){
    if(!editing||busy)return;
    if(suppressClick.current?.id===id&&suppressClick.current.until>Date.now()){
      suppressClick.current=null;return;
    }
    setCanvasControls(previous=>previous?.id===id&&previous.mode===mode?null:{id,mode});
  }
  function changeByKeyboard(id:string,key:string,action:CanvasAction){
    const delta=key==='ArrowLeft'?[-1,0]:key==='ArrowRight'?[1,0]:key==='ArrowUp'?[0,-1]:key==='ArrowDown'?[0,1]:null;
    if(!delta||!draft)return false;
    clearGesture();
    const [dx,dy]=delta;
    function step(base:Dashboard){
      const w=base.widgets.find(widget=>widget.id===id);
      if(!w?.position)return base;
      const x=w.position.x+dx+(action==='resize'?w.width-1:0);
      const y=w.position.y+dy+(action==='resize'?w.height-1:0);
      return canvasActionAtCell(base,id,action,x,y);
    }
    const next=step(draft);
    if(next!==draft){
      keyboardHandle.current=action+':'+id;
      mutate(current=>current===draft?next:step(current));
    }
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
    if(!isStudio||!editing||!draft||busy||widgetSession)return;
    clearGesture();
    for(const item of draft.widgets){
      const problem=widgetLinkProblem(item);
      if(!problem)continue;
      selectWidget(item.id,'data');
      setError('Revisa «'+item.title+'». '+problem);
      return;
    }
    setBusy(true);setError('');
    let primarySaved=false;
    try{
      const updated=normalizeDashboard({...draft,updatedAt:new Date().toISOString()});
      const api=new RestApiClient();
      await saveDashboardWithDefaults(api,updated,stored,entry=>{
        if(entry.dashboard.id===updated.id)primarySaved=true;
        setStored(current=>[...current.filter(row=>row.dashboard.id!==entry.dashboard.id),entry]);
      });
      setActive(updated.id);setToolsOpen(false);setDraft(null);setEditing(false);setWidgetSession(null);setLibraryOpen(false);
      setFeedback('Dashboard guardado en este workspace.');
    }catch(cause){
      const status=cause&&typeof cause==='object'&&'status' in cause?cause.status:undefined;
      if(primarySaved){
        const nextStep=status===409?'Hay un conflicto con otra definición. Sal del editor y actualiza los datos antes de reintentar.'
          :status===401||status===403?'Comprueba tus permisos y vuelve a guardar al reabrir el editor.'
          :'Puedes volver a guardar ahora o al reabrir el editor.';
        setError('El dashboard se ha guardado. Falta cambiar el predeterminado anterior. '+nextStep);
      }else if(status===409){
        setError('Hay un conflicto con otra definición guardada. Comprueba el dashboard existente antes de volver a guardar.');
      }else setError(cause instanceof Error && cause.message==='DASHBOARD_CONFIG_TOO_LARGE'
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
    setToolsOpen(false);setAddSource('');setActive(next.id);setDraft(next);setEditing(true);setWidgetSession(null);setLibraryOpen(true);setError('');setFeedback('');
  }
  async function archive(){
    if(!isStudio||editing||!selected?.settingId||busy)return;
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
    setDraft(importCandidate);setActive(importCandidate.id);setEditing(true);setWidgetSession(null);setLibraryOpen(false);
    setImportCandidate(null);setImportOpen(false);setImportJson('');setError('');
  }
  async function copyTemplate(){
    if(!isStudio||!dashboard)return;
    try{await copyToClipboard(exportDashboardTemplate(dashboard));setFeedback('Plantilla copiada. Importa el JSON en el workspace de destino.');}
    catch{setError('No se pudo copiar la plantilla. Comprueba el tamaño y los permisos del portapapeles.');}
  }
  async function copyConfig(){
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
    setSourceResults({});setNativeResults({});setCatalogState(null);setReload(n=>n+1);
  }
  function addWidget(kind:WidgetKind){
    if(!isStudio||!editing||!draft||busy)return;
    if(draft.widgets.length>=MAX_WIDGETS)return setError('Máximo de 36 widgets por dashboard.');
    const source = catalog.get(addSourceKey);
    const next=createWidgetDraft(kind,source);
    setFilterDraft(emptyFilter);
    setCompactPreview(false);setWidgetSession({widget:next,adding:true});setEditorTab('data');setMobilePanel('fields');setLibraryOpen(false);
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
      actions={chartActions.get(w.source)}/>;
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
    const timeChart=['line','area','hour'].includes(w.kind);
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
    return <section className="omni-dashboard__config-fieldset" style={card} aria-label="Configurar widget">
      <div className="omni-dashboard__editor-tabs" role="group" aria-label="Configuración del widget">{(['data','appearance','layout'] as const).map(tab=><button type="button" key={tab} aria-pressed={editorTab===tab} onClick={()=>setEditorTab(tab)}>{tab==='data'?(w.kind==='links'?'Enlaces':'Datos'):tab==='appearance'?'Estilo':'Posición'}</button>)}</div>
      {editorTab==='appearance'?<AppearanceEditor kind={w.kind} query={w.query} appearance={w.appearance??defaultAppearance()} onChange={value=>change('appearance',value)} styles={{field,btn,muted}}/>:editorTab==='data'&&<>
      <label style={{fontSize:12}}>Título del widget<input style={field} value={w.title} maxLength={90}
        onChange={e=>change('title',e.target.value)}/></label>
      <label style={{fontSize:12}}>Tipo de widget<select style={field} value={w.kind==='table'?'bar':w.kind}
        onChange={e=>{
          const kind=e.target.value as WidgetKind;
          if(kind==='answers')modifyWidget(w.id,{kind,aggregation:'count',compare:false,
            groupBy:w.kind==='analysis'?w.query?.dimensions[0]??w.groupBy:w.groupBy});
          else if(kind==='links')modifyWidget(w.id,{kind,links:w.links?.length?w.links:[makeDashboardLink()]});
          else modifyWidget(w.id,{kind,...(kind==='analysis'?{query:w.query??defaultAnalysisQuery()}:{})});
        }}>{widgetTypes.map(k=><option key={k} value={k}>{WIDGET_LABELS[k]}</option>)}</select></label>
      {w.kind==='text'?<label style={{fontSize:12}}>Contenido<textarea style={{...field,minHeight:120}} value={w.text} maxLength={4000} onChange={e=>change('text',e.target.value)}/></label>:
      w.kind==='shortcut'?<label style={{fontSize:12}}>URL HTTPS o ruta interna<input style={field} value={w.url} placeholder="/objects/supportCases" onChange={e=>change('url',e.target.value)}/></label>:
      w.kind==='links'?<DashboardLinkListEditor links={w.links??[]} onChange={links=>change('links',links)} styles={{field,btn,accent}}/>:<>
        <label style={{fontSize:12}}>Objeto de Twenty<select style={field} value={w.source} disabled={!catalogState||catalogState.fallback} onChange={e=>{
          const next = catalog.get(e.target.value);
          if (!next) return;
          setFilterDraft(emptyFilter);setAddSource(next.key);
          changeWidget(w.id,previous=>changeWidgetSource(previous,source,next));
        }}>
          {!source && <option value={w.source} disabled>{w.source} · No disponible</option>}
          {availableSources.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}
        </select></label>
        {w.kind==='analysis'?<AnalysisEditor query={w.query??defaultAnalysisQuery()} fields={fields}
          appearance={w.appearance??defaultAppearance()} dark={dark} onChange={value=>change('query',value)} styles={{field,btn,muted}}/>:
          w.kind==='answers'?<label style={{fontSize:12}}>Campo de respuesta<select aria-label="Campo de respuesta" style={field} value={w.groupBy}
            onChange={e=>{const group=e.target.value;changeWidget(w.id,previous=>changeWidgetGrouping(previous,group,source));}}>
            <option value="">Selecciona un campo</option>{optionsFor(fields,w.groupBy)}</select></label>:<>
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
        {['bar','donut','table'].includes(w.kind)&&<label style={{fontSize:12}}>Agrupar por<select style={field} value={w.groupBy} onChange={e=>{
          const group=e.target.value;
          changeWidget(w.id,previous=>changeWidgetGrouping(previous,group,source));
        }}>
          <option value="">Sin grupos</option>{optionsFor(fields,w.groupBy)}</select></label>}
        </>}
        {timeChart&&<label style={{fontSize:12}}>Fecha de referencia<select style={field} value={w.dateField}
          onChange={e=>change('dateField',e.target.value)}><option value="">Selecciona un campo</option>{optionsFor(dates,w.dateField)}</select></label>}
        {timeChart&&<label className="omni-dashboard__comparison-field">
          <input type="checkbox" checked={w.compare} disabled={!w.dateField} onChange={e=>change('compare',e.target.checked)}/>
          <span>Comparar con período anterior{w.compare&&(w.periodOverride??queryPeriod).key==='all'&&
            <small>Elige un período con fechas para ver la comparación.</small>}</span>
        </label>}
        <details key={'period-'+w.id}><summary>{timeChart||w.kind==='analysis'||w.kind==='answers'?'Período del widget':'Período y comparación'}</summary><div style={{display:'grid',gap:10}}>
        {!timeChart&&<label style={{fontSize:12}}>Fecha de referencia<select style={field} value={w.dateField}
          onChange={e=>change('dateField',e.target.value)}><option value="">Sin fecha</option>{optionsFor(dates,w.dateField)}</select></label>}
        <label style={{fontSize:12}}>Filtro temporal<select style={field} value={w.periodOverride?.key??'inherit'} onChange={e=>change('periodOverride',e.target.value==='inherit'?null:{key:e.target.value as Period['key']})}>
          <option value="inherit">Heredar del dashboard</option>{PERIOD_KEYS.filter(k=>k!=='custom').map(k=><option key={k} value={k}>{PERIOD_LABELS[k]}</option>)}</select></label>
        {!timeChart&&w.kind!=='analysis'&&w.kind!=='answers'&&<label style={{display:'flex',alignItems:'center',gap:7,fontSize:12}}>
          <input type="checkbox" checked={w.compare} onChange={e=>change('compare',e.target.checked)}/>Comparar con período anterior</label>}
        </div></details>
        <details key={'filters-'+w.id}><summary>Filtros del widget{w.filters.length?' ('+w.filters.length+')':''}</summary>
        <div className="omni-dashboard__filter-editor" aria-label="Filtros del widget">
          <header>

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
        </div></details>
      </>}
      </>}
      {editorTab==='layout'&&<>
      {widgetSession?.adding&&<p style={{margin:0,fontSize:12,color:muted}}>El widget ocupará la primera posición libre.</p>}
      <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>
        {!widgetSession?.adding&&<label style={{fontSize:12}}>Columna inicial<select style={field} value={(w.position?.x??0)+1} onChange={e=>change('position',{x:Number(e.target.value)-1,y:w.position?.y??0})}>
          {Array.from({length:GRID_COLUMNS-w.width+1},(_,i)=>i+1).map(n=><option key={n} value={n}>{n}</option>)}</select></label>}
        {!widgetSession?.adding&&<label style={{fontSize:12}}>Fila inicial<select style={field} value={(w.position?.y??0)+1} onChange={e=>change('position',{x:w.position?.x??0,y:Number(e.target.value)-1})}>
          {Array.from({length:Math.min(MAX_LAYOUT_ROWS-w.height+1,canvasBottom+12)},(_,i)=>i+1).map(n=><option key={n} value={n}>{n}</option>)}</select></label>}
        <label style={{fontSize:12}}>Anchura<select style={field} value={w.width} onChange={e=>{
          const width=Number(e.target.value);
          modifyWidget(w.id,{width,position:w.position?{...w.position,x:Math.min(w.position.x,GRID_COLUMNS-width)}:undefined});
        }}>
          {WIDTHS.map(n=><option key={n} value={n}>{n}/12</option>)}</select></label>
        <label style={{fontSize:12}}>Altura<select style={field} value={w.height} onChange={e=>{
          const height=Number(e.target.value);
          modifyWidget(w.id,{height,position:w.position?{...w.position,y:Math.min(w.position.y,MAX_LAYOUT_ROWS-height)}:undefined});
        }}>
          {Array.from({length:11},(_,i)=>i+2).map(n=><option key={n} value={n}>{n} filas</option>)}</select></label>
      </div>
      <p style={{margin:0,fontSize:12,color:muted}}>Los widgets que se solapen se desplazan a una posición libre. Puedes deshacer cualquier cambio.</p>
      </>}
      {!widgetSession?.adding&&<div style={{display:'flex',gap:6,borderTop:'1px solid '+border,paddingTop:10}}>
        <button type="button" style={btn} aria-label={'Duplicar '+w.title} disabled={busy||!draft||draft.widgets.length>=MAX_WIDGETS} onClick={()=>{
          const copy={...w,id:newId(),position:undefined,title:(w.title+' (copia)').slice(0,90)};
          setWidgetSession({widget:copy,adding:true});setEditorTab('data');setMobilePanel('fields');setFilterDraft(emptyFilter);
        }}>Duplicar</button>
        <button type="button" style={btn} aria-label={'Eliminar '+w.title} disabled={busy} onClick={()=>{
          mutate(d=>({...d,widgets:d.widgets.filter(item=>item.id!==w.id)}));closeInspector();
        }}>Eliminar</button>
      </div>}
    </section>;
  }

  function tileStyle(w:DashboardWidget){
    const appearance=normalizeAppearance(w.appearance);
    return {...card,background:appearance.background||surface,color:appearance.foreground||fg,borderColor:appearance.borderColor||border,
      ['--omni-foreground' as string]:appearance.foreground||fg,
      borderRadius:appearance.radius,padding:w.kind==='kpi'&&w.height===2&&!w.appearance?10:appearance.padding,
      display:'flex',flexDirection:'column' as const,
      minWidth:0,position:'relative' as const,overflow:'hidden'};
  }
  function renderWidgetTitle(w:DashboardWidget){
    const appearance=normalizeAppearance(w.appearance);
    return <div className="omni-dashboard__tile-heading" style={{fontSize:appearance.titleSize+1,flex:'0 1 auto',minWidth:0,
      overflowWrap:'anywhere',textAlign:appearance.alignment}}>
      {appearance.showTitle&&w.title}
      {appearance.subtitle&&<div style={{fontSize:11,fontWeight:400,marginTop:4,color:appearance.foreground||muted}}>{appearance.subtitle}</div>}
    </div>;
  }

  const pendingCommand=isStudio&&dashboard&&confirmation?.id===dashboard.id?confirmation:null;
  if(isStudio&&previewing&&dashboard)return <div style={{...basic,minWidth:0}}>
    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap',padding:12,borderBottom:'1px solid '+border}}>
      <div><strong style={{fontSize:13}}>Vista cliente</strong><p style={{fontSize:12,color:muted,margin:'4px 0 0'}}>Vista previa con los permisos de tu sesión actual. No guarda ni publica cambios.</p></div>
      <button type="button" style={btn} onClick={()=>setPreviewing(false)}>Volver a Studio</button>
    </div>
    <DashboardViewer previewDashboard={dashboard} embedded={embedded}/>
  </div>;

  return <div className="omni-dashboard" style={{ ...basic, ['--omni-rule' as string]:border,['--omni-accent' as string]:dark?'#9ABAF9':accent,['--omni-muted' as string]:muted,['--omni-panel' as string]:surface,['--omni-bg' as string]:bg,['--omni-foreground' as string]:fg, background: bg, padding: embedded ? 0 : 'clamp(12px, 2vw, 26px)', minHeight: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
    <style>{dashboardStyles}</style>
    <div hidden={!pendingCommand} style={{display:pendingCommand?'block':'none'}}>
      {pendingCommand&&<DashboardConfirmation {...confirmationCopy[pendingCommand.action]} styles={{card,btn,primary,muted}} onConfirm={confirmCommand} onCancel={cancelConfirmation}/>}
    </div>
    <div hidden={Boolean(pendingCommand)} style={{display:pendingCommand?'none':'contents'}}>
    <div hidden={Boolean(widget)} style={{display:widget?'none':'contents'}}>
    <header className="omni-dashboard__toolbar">
      <div style={{minWidth:0}}>
        <h1 style={{fontSize:'clamp(20px, 2.2vw, 25px)',lineHeight:1.2,margin:0,fontWeight:650,overflowWrap:'anywhere'}}>{dashboard?.title||'Dashboards'}</h1>
        {dashboard?.description&&<p style={{fontSize:13,color:muted,margin:'4px 0 0'}}>{dashboard.description}</p>}
      </div>
      <div className="omni-dashboard__tools">
        {editing&&draft?<>
          <button type="button" ref={addButton} style={btn} disabled={busy||draft.widgets.length>=MAX_WIDGETS} aria-expanded={libraryOpen}
            onClick={()=>{clearGesture();setToolsOpen(false);setLibraryOpen(v=>!v);}}>Añadir widget</button>
          <div className="omni-dashboard__history" role="group" aria-label="Historial">
            <button type="button" style={btn} aria-label="Deshacer" title="Deshacer" disabled={busy||!history.past.length} onClick={()=>changeHistory('undo')}><DashboardIcon name="undo"/></button>
            <button type="button" style={btn} aria-label="Rehacer" title="Rehacer" disabled={busy||!history.future.length} onClick={()=>changeHistory('redo')}><DashboardIcon name="redo"/></button>
          </div>
          <button type="button" style={btn} aria-label="Ajustes del dashboard" title="Ajustes del dashboard" aria-expanded={toolsOpen} onClick={()=>{setToolsOpen(v=>!v);setLibraryOpen(false);}}>Ajustes</button>
          <button type="button" ref={commandButton} style={btn} onClick={cancelEdit} disabled={busy}>Salir</button>
          <button type="button" style={primary} onClick={()=>void save()} disabled={busy||!dirty}>{busy?'Guardando…':'Guardar cambios'}</button>
        </>:<>
          {(isStudio||(!previewDashboard&&request.kind==='list'&&stored.length>1))&&<button type="button" ref={commandButton} style={btn} aria-expanded={toolsOpen} onClick={()=>setToolsOpen(v=>!v)}>{isStudio?'Opciones':'Cambiar dashboard'}</button>}
          {isStudio&&<button type="button" style={primary} onClick={dashboard?startEdit:()=>void createNew()} disabled={loading||busy||!!loadError}>{dashboard?'Editar diseño':'Crear dashboard'}</button>}
        </>}
      </div>
    </header>
    {loadError&&<div role="alert" style={{...card,display:'flex',gap:12,alignItems:'center',flexWrap:'wrap',fontSize:13}}>{loadError}<button type="button" style={btn} onClick={resetData}>Reintentar</button></div>}
    {error&&<div role="alert" style={{padding:11,borderRadius:8,border:'1px solid #DC6969',color:'#D94848',fontSize:12}}>{error}</div>}
    {editing&&catalogState?.fallback&&<p role="status" style={{fontSize:12,color:muted}}>No se pudieron comprobar los permisos del catálogo. Puedes revisar la configuración, pero los datos no se consultarán hasta actualizar correctamente.</p>}
    {feedback&&<div role="status" style={{fontSize:12,color:muted}}>{feedback}</div>}
    <div hidden={!toolsOpen} style={{display:toolsOpen?'block':'none'}}>
      {toolsOpen&&<section aria-label={editing?'Ajustes del dashboard':'Opciones del dashboard'} style={{...card,display:'flex',flexWrap:'wrap',alignItems:'center',gap:9}}>
        {editing&&dashboard?<>
          <label style={{fontSize:12,flex:'1 1 180px'}}>Título del dashboard<input style={field} value={dashboard.title} maxLength={90} onChange={e=>mutate(d=>({...d,title:e.target.value}))}/></label>
          <label style={{fontSize:12,flex:'2 1 240px'}}>Descripción<input style={field} value={dashboard.description} maxLength={240} onChange={e=>mutate(d=>({...d,description:e.target.value}))}/></label>
          <label style={{fontSize:12}}><input type="checkbox" checked={dashboard.isDefault} onChange={e=>mutate(d=>({...d,isDefault:e.target.checked}))}/> Predeterminado</label>
        </>:<>
          {stored.length>1&&<label style={{display:'grid',gap:4,fontSize:12}}>Cambiar dashboard
            <select style={field} value={selection??''} disabled={loading||busy}
              onChange={e=>{setToolsOpen(false);setActive(e.target.value);setDraft(null);setFeedback('');setLinkHelp(null);setPublishId(null);setExploration({dashboardId:'',filters:[]});setViewPeriod(undefined);setViewComparison(undefined);}}>
              {stored.map(row=><option key={row.dashboard.id} value={row.dashboard.id}>{row.dashboard.title}</option>)}
            </select>
          </label>}
          <div onClick={()=>setToolsOpen(false)} style={{display:'flex',gap:6,alignItems:'center',flexWrap:'wrap'}}>
          {isStudio&&<>
            <button style={btn} onClick={()=>void createNew()} disabled={editing||loading||busy||!!loadError}>Nuevo dashboard</button>
            <button style={btn} onClick={()=>void createNew(true)} disabled={editing||!dashboard||busy||loading||!!loadError}>Duplicar</button>
            <button style={btn} onClick={()=>dashboard&&setConfirmation({action:'archive',id:dashboard.id})} disabled={editing||!selected||!selected.settingId||busy||loading||!!loadError}>Archivar</button>
            <button style={btn} onClick={copyConfig} disabled={!dashboard}>Copiar JSON</button>
            <button style={btn} onClick={()=>dashboard&&setConfirmation({action:'template',id:dashboard.id})} disabled={!dashboard||busy}>Copiar plantilla</button>
            {enableMigration&&<button style={btn} onClick={()=>void migrateLegacy()} disabled={busy||editing||loading}>Migrar dashboards antiguos</button>}
            {enableLinks&&<button style={primary} type="button" aria-expanded={publishId===dashboard?.id} onClick={()=>{if(dashboard){setLinkHelp(null);setImportOpen(false);setPublishId(current=>current===dashboard.id?null:dashboard.id);}}} disabled={!dashboard||editing||busy||loading||!!loadError||selected?.storage!=='dedicated'}>Publicar en menú</button>}
            {enableLinks&&<button style={btn} onClick={()=>{setPublishId(null);void copyDashboardLink();}} disabled={!dashboard||editing||busy||selected?.storage!=='dedicated'}>Copiar enlace de consulta</button>}
            <button style={btn} onClick={()=>{setPublishId(null);setImportCandidate(null);setImportOpen(v=>!v);}} disabled={editing||loading||busy||!!loadError}>Importar</button>
          </>}
        </div></>}
      </section>}
    </div>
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
    {dashboard&&<div className="omni-dashboard__context">
      <label className="omni-dashboard__period"><DashboardIcon name="calendar"/>
        <select aria-label="Período" style={{...field,width:'auto'}} value={queryPeriod.key} onChange={e=>changePeriod(periodFrom({key:e.target.value,start:queryPeriod.start,end:queryPeriod.end}))}>{PERIOD_KEYS.map(k=><option key={k} value={k}>{PERIOD_LABELS[k]}</option>)}</select>
      </label>
      {queryPeriod.key==='custom'&&<>
        <label className="omni-dashboard__date">Desde<input type="date" style={field} value={queryPeriod.start??''} onChange={e=>changePeriod({key:'custom',start:e.target.value,end:queryPeriod.end})}/></label>
        <label className="omni-dashboard__date">Hasta<input type="date" style={field} min={queryPeriod.start} value={queryPeriod.end??''} onChange={e=>changePeriod({key:'custom',start:queryPeriod.start,end:e.target.value})}/></label>
      </>}
      {temporaryPeriod&&<button style={btn} onClick={()=>setViewPeriod(undefined)}>Restablecer período</button>}
      {!editing&&comparable.length>0&&<button type="button" className="omni-dashboard__compare-toggle"
        style={btn} aria-pressed={anyComparison}
        onClick={()=>setViewComparison({dashboardId:dashboard.id,enabled:!anyComparison})}>
        Comparar
      </button>}
      {!editing&&<ExplorationBar key={dashboard.id} dashboard={dashboard} catalog={catalog} filters={sessionFilters} theme={panelTheme} disabled={!canExplore} onApply={applyExploration} onRemove={index=>setExploration({dashboardId:dashboard.id,filters:sessionFilters.filter((_,i)=>i!==index)})} onClear={clearExploration}/>}
      {isStudio&&<button type="button" style={btn} disabled={busy||loading} onClick={()=>{clearGesture();setPreviewing(true);}}>Vista cliente</button>}
      {!editing&&<button style={btn} onClick={resetData}>Actualizar datos</button>}
      {editing&&<span role="status" style={{marginLeft:'auto',fontSize:12,color:muted}}>{dirty?'Cambios sin guardar':'Guardado'}</span>}
    </div>}
    <div hidden={!editing||!libraryOpen} style={{display:editing&&libraryOpen?'block':'none'}}>
      {editing&&libraryOpen&&<WidgetGallery sources={availableSources} sourceKey={addSourceKey} onSource={setAddSource} onAdd={addWidget}
        onClose={()=>setLibraryOpen(false)} ready={Boolean(catalogState&&!catalogState.fallback&&availableSources.length)} disabled={busy||!dashboard||dashboard.widgets.length>=MAX_WIDGETS}
        field={field} btn={btn} card={card} accent={accent}/>}
    </div>
    <div hidden={!dashboard||libraryOpen||Boolean(widget)} style={{display:dashboard&&!libraryOpen&&!widget?'block':'none'}}>
      {dashboard&&!libraryOpen&&!widget&&<div className="omni-dashboard__canvas">
        {editing&&canvasWidgets.length>0&&<div className="omni-dashboard__layout-helper"><span className="omni-dashboard__layout-desktop">Arrastra el asa para mover. Usa la esquina para cambiar el tamaño.</span><span className="omni-dashboard__layout-mobile">Toca el asa para reordenar o la esquina para ajustar el tamaño.</span></div>}
        <div hidden={!positionTool} style={{display:positionTool?'block':'none',position:'sticky',top:0,zIndex:4}}>
          {positionTool&&canvasControls&&<DashboardCanvasControls widget={positionTool} mode={canvasControls.mode} accent={accent} surface={surface} border={border}
            first={positionTool.id===canvasWidgets[0].id} last={positionTool.id===canvasWidgets[canvasWidgets.length-1].id}
            onStep={direction=>mutate(d=>stepCanvasWidget(d,positionTool.id,direction))}
            onResize={(width,height)=>mutate(d=>resizePositionedWidget(d,positionTool.id,width,height))}
            onInspect={()=>selectWidget(positionTool.id,'layout')} onClose={()=>setCanvasControls(null)}/>}
        </div>
        <div ref={gridRef} className="omni-dashboard__grid" data-editing={editing?'true':'false'} data-dragging={gesturePreview?'true':'false'}
          style={{display:'grid',position:'relative',gridTemplateColumns:'repeat(var(--omni-dashboard-columns, 12), minmax(0, 1fr))',gridAutoRows:`var(--omni-dashboard-auto-rows, ${GRID_ROW_HEIGHT}px)`,gap:GRID_GAP,alignItems:'stretch'}}
          onPointerLeave={()=>{if(gesture.current&&!gesture.current.captured)clearGesture();}}
          onPointerMove={e=>trackGesture(e.clientX,e.clientY,e.pointerId)}
          onPointerUp={e=>{trackGesture(e.clientX,e.clientY,e.pointerId);finishGesture(e.pointerId);}}
          onPointerCancel={e=>{if(gesture.current?.pointerId===e.pointerId)clearGesture();}}
          onLostPointerCapture={e=>{if(gesture.current?.pointerId===e.pointerId)clearGesture();}}
          onKeyDown={e=>{if(e.key==='Escape'&&(gesture.current||canvasControls)){e.preventDefault();clearGesture();}}}>
          {/* Remote DOM keeps an existing host tile at each slot while layout positions change. */}
          {canvasWidgets.map((w,slot)=>{
            const box=pendingPositions?.get(w.id)??w;
            const appearance=normalizeAppearance(w.appearance);
            const compact=w.kind==='kpi'||!isDataWidget(w.kind);
            const height=Math.max(compact?116:278,box.height*(compact?32:44));
            return <section key={slot} className="omni-dashboard__widget" data-wide={w.width>=8?'true':'false'}
              data-selected={canvasControls?.id===w.id||gesturePreview?.id===w.id?'true':'false'} data-gesture={gesturePreview?.id===w.id?'true':'false'}
              style={{...tileStyle(w),
                gridColumn:'var(--omni-dashboard-column, '+(box.position!.x+1)+' / span '+box.width+')',
                gridRow:'var(--omni-dashboard-row, '+(box.position!.y+1)+' / span '+box.height+')',
                ['--omni-dashboard-widget-height' as string]:height+'px',minHeight:'var(--omni-dashboard-min-height, 0px)',
              }}>
              <div className="omni-dashboard__widget-header" style={{marginBottom:editing?7:10,flexShrink:0}}>
                {editing&&<button type="button" className="omni-dashboard__handle" ref={node=>bindHandle(w.id,'move',node)}
                  style={{...btn,padding:3,minWidth:28,minHeight:28,cursor:'grab',borderColor:'transparent',color:muted}}
                  disabled={busy} aria-label={'Mover '+w.title+'. Usa las flechas para posicionarlo.'} title="Mover widget"
                  onPointerDown={e=>startGesture(e,w.id,'move')} onClick={()=>openCanvasControls(w.id,'move')}
                  onKeyDown={e=>{if(changeByKeyboard(w.id,e.key,'move'))e.preventDefault();}}>
                  <DashboardIcon name="grip"/>
                </button>}
                {editing?<button type="button" className="omni-dashboard__widget-title" title={'Configurar '+w.title}
                  aria-label={'Configurar '+w.title} ref={node=>{if(node)widgetTitleRefs.current.set(w.id,node);else widgetTitleRefs.current.delete(w.id);}}
                  style={{padding:0,background:'transparent',color:'inherit',border:0,cursor:'pointer',fontSize:appearance.titleSize+1,fontWeight:650}}
                  onClick={()=>selectWidget(w.id)}>{w.title}</button>
                  :renderWidgetTitle(w)}
                {editing&&<button title="Editar widget" aria-label={'Editar widget '+w.title} type="button"
                  className="omni-dashboard__widget-gear" style={{...btn,padding:4,minWidth:26,minHeight:26,borderColor:'transparent'}}
                  onClick={()=>selectWidget(w.id)}><DashboardIcon name="edit"/></button>}
              </div>
              <div className="omni-dashboard__widget-space omni-chart-slot" style={{paddingBottom:editing?12:0}}>
                <Fragment key={w.id}>{renderChart(w)}</Fragment>
              </div>
              {editing&&<button type="button" title="Cambiar tamaño"
                aria-label={'Redimensionar '+w.title+'. Usa las flechas o elige un tamaño.'} className="omni-dashboard__handle"
                ref={node=>bindHandle(w.id,'resize',node)} disabled={busy}
                style={{...btn,position:'absolute',right:1,bottom:1,minWidth:27,minHeight:27,padding:3,borderColor:'transparent',cursor:'nwse-resize',color:muted}}
                onPointerDown={e=>startGesture(e,w.id,'resize')} onClick={()=>openCanvasControls(w.id,'resize')}
                onKeyDown={e=>{if(changeByKeyboard(w.id,e.key,'resize'))e.preventDefault();}}>
                <DashboardIcon name="resize"/>
              </button>}
            </section>;
          })}
          {!canvasWidgets.length&&<div style={{...card,gridColumn:'1 / -1',gridRow:'span 3',padding:24,textAlign:'center'}}>
            <h2 style={{fontSize:17,margin:'0 0 8px'}}>{editing?'Añade el primer widget':'Este dashboard todavía no tiene contenido'}</h2>
            {editing&&<button type="button" style={btn} onClick={()=>setLibraryOpen(true)}>Abrir biblioteca de widgets</button>}
          </div>}
        </div>
      </div>}
    </div>
    </div>
    <div hidden={!widget} style={{display:widget?'block':'none'}}>
      {widget&&widgetSession&&<section aria-label="Editor de widget" style={{display:'grid',gap:16}}>
        <header className="omni-dashboard__config-bar">
          <div style={{minWidth:0}}>
            <button type="button" style={{...btn,background:'transparent',borderColor:'transparent',paddingLeft:0,color:muted}}
              onClick={closeInspector}>Volver al lienzo</button>
            <h2 ref={inspectorHeading} tabIndex={-1} style={{fontSize:22,margin:'2px 0 0'}}>{widgetSession.adding?'Nuevo widget':'Editar widget'}</h2>
          </div>
          <div className="omni-dashboard__tools">
            <button type="button" style={btn} onClick={closeInspector}>Cancelar</button>
            <button type="button" style={primary} disabled={!widget.title.trim()||(widget.kind==='answers'&&!widget.groupBy)||Boolean(linkProblem)}
              onClick={applyWidget}>{widgetSession.adding?'Añadir al dashboard':'Aplicar al dashboard'}</button>
          </div>
          <div className="omni-dashboard__mobile-panels" role="group" aria-label="Panel del editor">
            <button type="button" style={btn} aria-pressed={mobilePanel==='fields'} onClick={()=>setMobilePanel('fields')}>Configurar</button>
            <button type="button" style={btn} aria-pressed={mobilePanel==='preview'} onClick={()=>setMobilePanel('preview')}>Vista previa</button>
          </div>
        </header>
        {error&&<p role="alert" style={{color:dark?'#FFA2A2':'#B53745',margin:0}}>{error}</p>}
        {linkProblem&&<p role="status" style={{color:muted,margin:0,fontSize:13}}>{linkProblem}</p>}
        <div className="omni-dashboard__config" data-panel={mobilePanel} style={{colorScheme:dark?'dark':'light'}}>
          <div className="omni-dashboard__config-preview">
            <div className="omni-dashboard__preview-meta">
              <div><h3>Vista previa</h3>{widget.kind!=='links'&&<span>{PERIOD_LABELS[(widget.periodOverride??queryPeriod).key]}</span>}</div>
              <div className="omni-dashboard__preview-controls" role="group" aria-label="Ancho de la vista previa">
                <button type="button" style={btn} aria-pressed={!compactPreview} onClick={()=>setCompactPreview(false)}>Amplia</button>
                <button type="button" style={btn} aria-pressed={compactPreview} onClick={()=>setCompactPreview(true)}>Compacta</button>
              </div>
            </div>
            <div className="omni-dashboard__preview-plot" data-compact={compactPreview?'true':'false'} style={{...tileStyle(widget),
              minHeight:widget.kind==='kpi'||!isDataWidget(widget.kind)?140:340}}>
              {renderWidgetTitle(widget)}
              <div className="omni-dashboard__widget-space omni-chart-slot" style={{marginTop:12}}><Fragment key={widget.id}>{renderChart(widget)}</Fragment></div>
            </div>
          </div>
          {widgetEditor(widget)}
        </div>
      </section>}
    </div>
    </div>
  </div>;
}
