import { surface as ui } from './surface-tokens.ts';
import { DashboardOverview, gridArea, slotLabel } from './dashboard-overview.tsx';
import { DashboardIcon } from './dashboard-icon.tsx';
import { startCanvasScroll } from './dashboard-drag-scroll.ts';
import { dashboardStyles } from './dashboard-styles.ts';
import { DashboardViewer, useDashboardReader, NUMERIC, PERIOD_KEYS } from './dashboard-reader.tsx';
import { changeWidgetGrouping, changeWidgetSource, createWidgetDraft, referenceDates } from '../lib/dashboard-widget-draft.ts';
import { WidgetGallery, widgetTypes } from './dashboard-widget-gallery.tsx';
import { AnalysisEditor, AppearanceEditor } from './dashboard-analysis-editor.tsx';
import { DashboardLinkListEditor } from './dashboard-link-list-editor.tsx';
import { DashboardTemplateReview } from './dashboard-template-review.tsx';
import { WorkspaceAppearanceBoundary } from './workspace-appearance-context.tsx';
import { appearanceWithDashboardTheme } from '../lib/dashboard-theme.ts';
import { DashboardConfirmation } from './dashboard-confirmation.tsx';
import { DashboardPublishPanel } from './dashboard-publish-panel.tsx';
import { DashboardCanvasControls, WidgetSizePicker, LayoutConflict } from './dashboard-canvas-controls.tsx';
import {
  resizeCanvasWidget, stepCanvasWidget, insertCanvasWidget, canvasActionAtCell,
  proposeCanvasDrag, proposeCanvasSwap, canvasConflict, fitCanvasHeight, openCanvasSlots, replaceCanvasWidget, type CanvasProposal,
  GRID_ROW_HEIGHT, GRID_GAP, POSITIONED_CANVAS_MIN_WIDTH, type CanvasAction,
} from '../lib/dashboard-canvas.ts';
import { exportDashboardTemplate, inspectDashboardTemplate, isDashboardTemplateBlocker } from '../lib/dashboard-template.ts';
import { defaultAnalysisQuery, defaultAppearance, normalizeAppearance, safeDashboardUrl } from '../lib/dashboard-advanced-config.ts';
import { Fragment, useEffect, useId, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { t, copyToClipboard, useLocation, useUserId } from 'twenty-sdk/front-component';
import { IDS } from '../constants/ids.ts';
import {
  WIDGET_LABELS, PERIOD_LABELS, MAX_DASHBOARDS, MAX_WIDGETS, MAX_WIDGET_FILTERS, MIN_WIDGET_HEIGHT, MAX_WIDGET_HEIGHT,
  createDashboard, dashboardLinkListProblem, defaultDashboard, isDataWidget, makeDashboardLink, newId, normalizeDashboard,
  sizeWidgetDraft, createDraftHistory, applyDraftChange, undoDraft, redoDraft, GRID_COLUMNS, MAX_LAYOUT_ROWS,
  type Source, type WidgetKind, type Dashboard, type DashboardWidget, type DashboardFilter, type Period,
} from '../lib/dashboard-model.ts';
import { persistDashboard, previousDefaultDashboards, saveDashboardWithDefaults, removeDashboard, migrateLegacyDashboards, importDashboard, exportDashboard, MAX_DASHBOARD_IMPORT_LENGTH } from '../lib/dashboard-store.ts';
import { dashboardValues } from '../lib/dashboard-analytics.ts';
import { displayDashboardValue, fieldLabel, fieldOptions, type DashboardField } from '../lib/dashboard-metadata.ts';
import { getDashboardLink } from '../lib/dashboard-links.ts';
import { findStandalonePageLayoutId } from '../lib/admin-navigation.ts';
import { canManageDashboardDefinitions } from '../lib/dashboard-access.ts';

const CALCULATIONS: Record<DashboardWidget['aggregation'], string> = {
  count: 'Count records', ratio: 'Percentage of records', distinct: 'Unique values',
  sum: 'Sum', avg: 'Average', min: 'Minimum', max: 'Maximum',
};
const WIDTHS=Array.from({length:10},(_,i)=>i+3);
type GridGesture = {
  id:string; pointerId:number; mode:CanvasAction; base:Dashboard; heightOnly:boolean;
  startX:number; startY:number; startTop:number; x:number; y:number; width:number;
  captured:boolean; dragged:boolean; handle:HTMLButtonElement; stopScroll?:()=>void; scrollLimit?:number;
};
type GesturePreview=CanvasProposal;
const confirmationCopy = {
  discard: {title:'Discard changes?',description:'Any unsaved changes to this draft will be lost.',confirmLabel:'Discard',cancelLabel:'Keep editing'},
  archive: {title:'Archive this dashboard?',description:'The dashboard will be hidden and its data will be kept. First, remove any menu shortcuts you no longer need.',confirmLabel:'Archive',cancelLabel:'Cancel'},
  template: {title:'Copy the portable template?',description:'The copy includes titles, labels, and text. Review the content before sharing it. Filters, percentage values, and links are omitted.',confirmLabel:'Copy template',cancelLabel:'Cancel'},
} as const;
type DashboardConfirmationAction = keyof typeof confirmationCopy;
type FilterDraft = DashboardFilter & { index?: number };
const emptyFilter: FilterDraft = { field: '', operator: 'eq', value: '' };
const filterModes = [['eq', 'Include'], ['neq', 'Exclude']] as const;
const filterConditions = {
  array: { eq: 'Contains', neq: 'Does not contain' },
  scalar: { eq: 'Equals', neq: 'Does not equal' },
};

function widgetLinkProblem(widget:DashboardWidget):string|undefined {
  if(widget.kind==='links')return dashboardLinkListProblem(widget.links);
  if(widget.kind==='shortcut'&&widget.url.trim()&&!safeDashboardUrl(widget.url))
    return t('Use an HTTPS URL or an internal Twenty path.');
}

type DashboardPageProps = {
  embedded?: boolean;
  mode: 'studio';
  enableLinks?: boolean;
  enableMigration?: boolean;
};

export function Dashboards(props:DashboardPageProps){
  return <WorkspaceAppearanceBoundary><DashboardStudioAccess {...props}/></WorkspaceAppearanceBoundary>;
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
  if(status==='allowed')return <DashboardWorkspace key={userId} {...props}/>;
  return <section aria-label={t('Dashboard Studio permissions')} style={{padding:16}}>
    {status==='loading'?<p role="status">{t('Checking dashboard permissions…')}</p>:status==='denied'
      ?<p role="alert">{t('Dashboard Studio requires the Applications permission and read and write access to Support Dashboards.')}</p>
      :<><p role="alert">{t('Could not check Dashboard Studio permissions.')}</p><button type="button" onClick={()=>{setCheck(undefined);setAttempt(n=>n+1);}}>{t('Retry')}</button></>}
  </section>;
}

function DashboardWorkspace({ embedded = false, enableLinks = false, enableMigration = false }: DashboardPageProps) {
  const location=useLocation();
  const gridRef=useRef<HTMLDivElement|null>(null);
  const scrollAnchor=useRef<HTMLSpanElement|null>(null);
  const observedGridWidth=useRef(0);
  const suppressClick=useRef(false);
  const [overview,setOverview]=useState<{id?:string;preview?:Dashboard}|null>(null);
  const [canvasNotice,setCanvasNotice]=useState('');
  const arrangeButton=useRef<HTMLButtonElement>(null);
  const restoreArrangeFocus=useRef(false);
  useEffect(()=>{
    if(!overview&&restoreArrangeFocus.current){
      restoreArrangeFocus.current=false;
      arrangeButton.current?.focus?.();
    }
  },[overview]);
  const [canvasControls,setCanvasControls]=useState<{id:string;mode:CanvasAction}|null>(null);
  const gesture=useRef<GridGesture|null>(null);
  useEffect(()=>()=>gesture.current?.stopScroll?.(),[]);
  const pendingGesture=useRef<GesturePreview|null>(null);
  const [gesturePreview,setGesturePreview]=useState<GesturePreview|null>(null);
  const [libraryOpen,setLibraryOpen]=useState(false);
  const [history,setHistory]=useState(()=>createDraftHistory(null));
  const draft=history.present;
  function setDraft(value:Dashboard|null){setOverview(null);setCanvasNotice('');setHistory(createDraftHistory(value));}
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
  const [previewWidth,setPreviewWidth]=useState<'canvas'|'wide'|'compact'>('canvas');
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
      if(!active||!entries[0])return;
      observedGridWidth.current=entries[0].contentRect.width;
      if(gesture.current&&Math.abs(observedGridWidth.current-gesture.current.width)>1)clearGesture();
    });
    observer.observe(node);
    return ()=>{active=false;observer.disconnect();};
  },[editing,previewing,confirmation,editingWidget,libraryOpen,overview]);
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState('');
  const [importOpen,setImportOpen]=useState(false);
  const [importJson,setImportJson]=useState('');
  const [importCandidate,setImportCandidate]=useState<Dashboard|null>(null);
  const [linkHelp,setLinkHelp]=useState<{id:string;url:string}|null>(null);
  const [publishId,setPublishId]=useState<string|null>(null);
  const [toolsOpen,setToolsOpen]=useState(false);
  const [addSource,setAddSource]=useState<Source>('');
  const [filterDraft, setFilterDraft] = useState<FilterDraft>(emptyFilter);
  const filterModeName = useId();

  const widget=widgetSession?.widget??null;
  const {
    canvasWidgets,pairs,selection,selected,stored,setStored,setActive,dashboard,loading,loadError,
    errors,error,setError,resetData,catalogState,catalog,sourceResults,queryPeriod,clearExploration,
    setViewPeriod,setViewComparison,setExploration,renderChart,renderContext,renderWidgetTitle,
    tileStyle,textScrollProps,pageStyle,dark,theme,locale,basic,accent,accentInk,muted,border,btn,primary,field,card,
  }=useDashboardReader({embedded,studio:{
    draft,editing,previewing,widget,filterField:filterDraft.field,onPeriod:period=>mutate(d=>({...d,period})),
  }});
  const showPublication=Boolean(enableLinks&&dashboard&&selected?.storage==='dedicated'&&!editing&&!loading&&!loadError&&publishId===dashboard.id);
  const linkProblem=widget?widgetLinkProblem(widget):undefined;
  const canvasBottom=canvasWidgets.reduce((bottom,w)=>Math.max(bottom,w.position!.y+w.height),0);
  const dirty=Boolean(editing&&draft&&(history.initial!==draft||!stored.some(row=>row.dashboard.id===draft.id)||previousDefaultDashboards(draft,stored).length>0));
  const heightLayout=useMemo(()=>widget&&draft&&!widgetSession?.adding?fitCanvasHeight(draft,widget):undefined,[widget,draft,widgetSession?.adding]);
  const widgetConflict=widget&&draft&&!widgetSession?.adding&&!heightLayout?canvasConflict(draft,widget):undefined;
  const newSlot=useMemo(()=>widgetSession?.adding&&draft
    ?openCanvasSlots(draft,widgetSession.widget,true)[0]?.position:undefined,[widgetSession,draft]);
  const noSpace=widgetSession?.adding&&!newSlot;
  const dragBox=gesturePreview?.box;
  const resizing=gesture.current?.mode==='resize';
  const narrowDrag=Boolean(gesture.current&&gesture.current.width<POSITIONED_CANVAS_MIN_WIDTH);
  const previewTiles=useMemo(()=>gesturePreview&&resizing&&!gesturePreview.blockedBy
    ?new Map(gesturePreview.layout.widgets.map(item=>[item.id,item])):undefined,[gesturePreview,resizing]);
  const positionTool=canvasWidgets.find(item=>item.id===canvasControls?.id);
  const availableSources = useMemo(()=>[...catalog.values()].sort((a,b) => a.label.localeCompare(b.label, locale)),[catalog,locale]);
  const dashboardSource = dashboard?.widgets.find(item => isDataWidget(item.kind) && catalog.has(item.source))?.source;
  const addSourceKey = [addSource, dashboardSource, 'supportCases'].find(key => key && catalog.has(key)) ?? availableSources[0]?.key ?? '';

  function startEdit(){
    if(!dashboard||busy)return;
    clearExploration();setViewPeriod(undefined);setPublishId(null);
    setToolsOpen(false);setAddSource('');setDraft(dashboard);
    setEditing(true);setWidgetSession(null);setLibraryOpen(false);setFeedback('');setError('');
  }
  function closeDraft(){
    clearGesture();
    setToolsOpen(false);setDraft(null);setEditing(false);setWidgetSession(null);setLibraryOpen(false);setError('');
  }
  function cancelEdit(){
    if(!draft||busy)return;
    if(dirty)setConfirmation({action:'discard',id:draft.id});
    else closeDraft();
  }
  function cancelConfirmation(){
    restoreCommandFocus.current=true;
    setConfirmation(null);
  }
  function confirmCommand(){
    if(!confirmation||dashboard?.id!==confirmation.id||busy)return;
    const {action}=confirmation;
    setConfirmation(null);
    if(action==='discard')closeDraft();
    else if(action==='archive')void archive();
    else void copyTemplate();
  }
  function mutate(updater:(d:Dashboard)=>Dashboard){
    if(!editing||busy)return;
    setHistory(previous=>applyDraftChange(previous,updater));
  }
  function changeHistory(direction:'undo'|'redo'){
    if(!editing||busy)return;
    clearGesture();setCanvasNotice('');setFilterDraft(emptyFilter);
    setOverview(previous=>previous?{}:null);
    setHistory(previous=>direction==='undo'?undoDraft(previous):redoDraft(previous));
  }
  function selectWidget(id:string,tab:'data'|'appearance'|'layout'='data'){
    const selected=draft?.widgets.find(item=>item.id===id);
    if(!editing||busy||!selected)return;
    clearGesture();setToolsOpen(false);setLibraryOpen(false);setFilterDraft(emptyFilter);setEditorTab(tab);setMobilePanel('fields');
    setPreviewWidth('canvas');setWidgetSession({widget:selected,adding:false});
  }
  function changeWidget(id:string,update:(w:DashboardWidget)=>DashboardWidget){
    setWidgetSession(session=>session?.widget.id===id?{...session,widget:update(session.widget)}:session);
  }
  function modifyWidget(id:string,partial:Partial<DashboardWidget>){
    changeWidget(id,w=>({...w,...partial}));
  }
  function applyWidget(){
    if(!widgetSession||!widget||!widget.title.trim()||busy||linkProblem||widgetConflict||noSpace)return;
    const placed={...widget,title:widget.title.trim()};
    if(widgetSession.adding){
      mutate(d=>d.widgets.length>=MAX_WIDGETS?d:{...d,widgets:[...d.widgets,{...placed,position:newSlot}]});
    }else{
      mutate(d=>replaceCanvasWidget(d,placed));
    }
    closeInspector();
  }
  function clearGesture(){
    if(gesture.current?.dragged)suppressClick.current=true;
    gesture.current?.stopScroll?.();
    gesture.current=null;pendingGesture.current=null;setGesturePreview(null);setCanvasControls(null);
  }
  function startGesture(event:ReactPointerEvent<HTMLButtonElement>,id:string,mode:CanvasAction,heightOnly=false){
    if(!editing||!draft||busy||gesture.current||event.button!==0||!Number.isFinite(event.clientX)||!Number.isFinite(event.clientY))return;
    let width=observedGridWidth.current;
    if(!(width>0)){
      // ResizeObserver is asynchronous in Twenty. Some hosts also expose the cached offset width.
      try{width=Number(gridRef.current?.offsetWidth);}catch{width=0;}
    }
    suppressClick.current=false;
    const grid=gridRef.current;
    if(!grid||!Number.isFinite(width)||width<=0)return;
    setCanvasNotice('');
    // WebKit's default mouse action blurs buttons after pointerdown, which
    // would send Escape to the host instead of the active gesture.
    event.preventDefault();
    event.currentTarget.focus?.({preventScroll:true});
    const current:GridGesture={
      id,pointerId:event.pointerId,mode,base:draft,heightOnly,handle:event.currentTarget,
      startX:event.clientX,startY:event.clientY,startTop:grid.getBoundingClientRect().top,
      x:event.clientX,y:event.clientY,width,captured:false,dragged:false,
    };
    // Prime the remote geometry cache before the first move on a responsive grid.
    if(mode==='move'&&width<POSITIONED_CANVAS_MIN_WIDTH)
      for(let i=0;i<canvasWidgets.length;i++)grid.children[i]?.getBoundingClientRect();
    gesture.current=current;
    try{
      const capture=event.currentTarget.setPointerCapture(event.pointerId);
      current.captured=true;
      void Promise.resolve(capture).catch(()=>{current.captured=false;});
    }catch{/* The gesture can still finish inside the canvas without pointer capture. */}
  }
  function trackGesture(x:number,y:number,pointerId:number){
    const current=gesture.current;
    if(!current||current.pointerId!==pointerId||!Number.isFinite(x)||!Number.isFinite(y))return;
    current.x=x;current.y=y;
    const grid=gridRef.current;
    if(!grid)return;
    if(!current.dragged){
      if(Math.hypot(x-current.startX,y-current.startY)<6)return;
      current.dragged=true;
      if(scrollAnchor.current)current.stopScroll=startCanvasScroll(grid,scrollAnchor.current,current.handle,current,
        ()=>trackGesture(current.x,current.y,pointerId));
    }
    const bounds=grid.getBoundingClientRect();
    const dx=current.heightOnly?0:x-current.startX;
    const dy=y-current.startY+current.startTop-bounds.top;
    const narrow=current.width<POSITIONED_CANVAS_MIN_WIDTH;
    let next:CanvasProposal|undefined;
    if(current.mode==='resize'){
      next=proposeCanvasDrag(current.base,current.id,'resize',dx,dy,current.width);
      const height=next?.box.height??canvasWidgets.find(w=>w.id===current.id)!.height;
      current.scrollLimit=height===MAX_WIDGET_HEIGHT?1:height===MIN_WIDGET_HEIGHT?-1:0;
    }else if(narrow){
      // Responsive tiles wrap according to their content rather than desktop cells.
      const target=canvasWidgets.find((_,i)=>{
        const rect=grid.children[i]?.getBoundingClientRect();
        return rect&&x>=rect.left&&x<rect.right&&y>=rect.top&&y<rect.bottom;
      });
      if(target)next=proposeCanvasSwap(current.base,current.id,target.id);
    }else{
      next=proposeCanvasDrag(current.base,current.id,'move',dx,dy,current.width,{
        x:x-bounds.left,y:y-bounds.top,bottom:canvasBottom,
      });
    }
    const before=pendingGesture.current?.box,after=next?.box;
    if(before?.position?.x===after?.position?.x&&before?.position?.y===after?.position?.y&&
       before?.width===after?.width&&before?.height===after?.height)return;
    pendingGesture.current=next??null;setGesturePreview(next??null);
  }
  function finishGesture(pointerId:number){
    const current=gesture.current;
    if(!current||current.pointerId!==pointerId)return;
    const next=pendingGesture.current;
    if(!current.dragged){gesture.current=null;return;}
    clearGesture();
    if(next?.blockedBy){
      setCanvasNotice(t('Space occupied. The layout has not changed.'));
    }else if(next){
      keyboardHandle.current=current.mode+':'+current.id;
      mutate(d=>d===current.base?next.layout:d);
    }
  }
  function openCanvasControls(id:string,mode:CanvasAction,detail:number){
    if(!editing||busy||!draft)return;
    if(suppressClick.current&&detail!==0){suppressClick.current=false;return;}
    if(mode==='move'&&canvasControls?.mode==='move'&&canvasControls.id!==id){
      const plan=proposeCanvasSwap(draft,canvasControls.id,id);
      if(plan){
        mutate(d=>d===draft?plan.layout:d);
        setCanvasControls(null);
        setCanvasNotice(t('Swapped “{first}” and “{second}”.',{first:plan.box.title,second:plan.swapWith!.title}));
      }
      return;
    }
    setCanvasNotice('');
    setCanvasControls(previous=>previous?.id===id&&previous.mode===mode?null:{id,mode});
  }
  function arrange(id?:string){
    clearGesture();setCanvasNotice('');setOverview({id});
  }
  function changeByKeyboard(id:string,key:string,action:CanvasAction){
    const delta=key==='ArrowLeft'?[-1,0]:key==='ArrowRight'?[1,0]:key==='ArrowUp'?[0,-1]:key==='ArrowDown'?[0,1]:null;
    if(!delta||!draft)return false;
    clearGesture();
    const [dx,dy]=delta;
    function step(base:Dashboard){
      const w=base.widgets.find(widget=>widget.id===id);
      if(!w?.position)return base;
      if(action==='move'&&observedGridWidth.current>0&&observedGridWidth.current<POSITIONED_CANVAS_MIN_WIDTH)
        return stepCanvasWidget(base,id,dx+dy>0?1:-1);
      const x=w.position.x+dx+(action==='resize'?w.width-1:0);
      const y=w.position.y+dy+(action==='resize'?w.height-1:0);
      const next=canvasActionAtCell(base,id,action,x,y);
      if(action!=='move'||next!==base)return next;
      const neighbour=canvasConflict(base,{...w,position:{x,y}});
      return neighbour?proposeCanvasSwap(base,id,neighbour.id)?.layout??base:base;
    }
    const next=step(draft);
    setCanvasNotice(next===draft?t('No room in that direction.'): '');
    if(next!==draft){
      keyboardHandle.current=action+':'+id;
      mutate(current=>current===draft?next:step(current));
    }
    return true;
  }
  async function copyDashboardLink(){
    if(!dashboard||!enableLinks||editing||!selected||selected.storage!=='dedicated')return;
    const id=dashboard.id;
    let url:string|null=null;
    try{
      const pageLayoutId=await findStandalonePageLayoutId(IDS.LAYOUT_SUPPORT_HOME);
      if(!pageLayoutId||!location)throw Error('DASHBOARD_PAGE_UNAVAILABLE');
      url=getDashboardLink({origin:location.origin,pathname:'/page/'+encodeURIComponent(pageLayoutId),search:''},id);
      if(!url)throw Error('DASHBOARD_LINK_UNAVAILABLE');
      setLinkHelp({id,url});
      await copyToClipboard(url);
      setFeedback(t('Dashboard link copied.'));
    }catch{setError(url?t('Could not copy the link. Select the link in the field below.'):t('Could not generate the view link. Make sure the dashboards page is installed.'));}
  }
  async function migrateLegacy(){
    if(!enableMigration||busy||editing)return;
    setBusy(true);setError('');setFeedback('');
    try{
      const count=await migrateLegacyDashboards(new RestApiClient());
      setFeedback(count?t('Dashboards migrated: {count}. The originals were kept.', { count }):t('No dashboards are pending migration.'));
      resetData();
    }catch{setError(t('Could not migrate dashboards. The legacy records are still available. Check your permissions and try again.'));}
    finally{setBusy(false);}
  }
  async function save(){
    if(!editing||!draft||busy||widgetSession)return;
    clearGesture();
    for(const item of draft.widgets){
      const problem=widgetLinkProblem(item);
      if(!problem)continue;
      selectWidget(item.id,'data');
      setError(t('Review «')+item.title+'». '+problem);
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
      setFeedback(t('Dashboard saved in this workspace.'));
    }catch(cause){
      const status=cause&&typeof cause==='object'&&'status' in cause?cause.status:undefined;
      if(primarySaved){
        const nextStep=status===409?t('There is a conflict with another definition. Exit the editor and refresh the data before trying again.')
          :status===401||status===403?t('Check your permissions, then reopen the editor and try saving again.')
          :t('You can try saving again now or after reopening the editor.');
        setError((t('Dashboard saved. The previous default still needs to be changed.') + ' ')+nextStep);
      }else if(status===409){
        setError(t('There is a conflict with another saved definition. Review the existing dashboard before saving again.'));
      }else setError(cause instanceof Error && cause.message==='DASHBOARD_CONFIG_TOO_LARGE'
        ?t('The layout exceeds the 45,000-character limit. Reduce the draft\'s content before saving.')
        :t('Could not save the dashboard. Check your permissions and try again.'));
    }
    finally{setBusy(false);}
  }
  async function createNew(copy=false){
    if(editing||busy||loading||loadError)return;
    if(stored.length>=MAX_DASHBOARDS)return setError(t('Up to 30 dashboards per workspace.'));
    const next=copy&&dashboard?{...dashboard,id:newId(),title:dashboard.title+(' ' + t('(copy)')),isDefault:false,
      widgets:dashboard.widgets.map(w=>({...w,id:newId()}))}:createDashboard();
    setToolsOpen(false);setAddSource('');setActive(next.id);setDraft(next);setEditing(true);setWidgetSession(null);setLibraryOpen(true);setError('');setFeedback('');
  }
  async function archive(){
    if(editing||!selected?.settingId||busy)return;
    setBusy(true);setError('');
    try{
      const api=new RestApiClient();
      const recordId=selected.storage==='legacy'
        ?await persistDashboard(api,selected.dashboard,null):selected.settingId;
      await removeDashboard(api,recordId);
      setStored(current=>current.filter(row=>row.dashboard.id!==selected.dashboard.id));
      setActive('');setFeedback(t('Dashboard archived.'));
    }catch{setError(t('Could not archive the dashboard. Check permissions for Support Settings.'));}
    finally{setBusy(false);}
  }
  function importConfig(){
    if(editing||busy||loading||loadError)return;
    try{
      if(stored.length>=MAX_DASHBOARDS)throw Error('limit');
      const next=importDashboard(importJson);
      setImportCandidate(next);setError('');
    }catch(cause){
      setError(cause instanceof Error && cause.message==='DASHBOARD_CONFIG_TOO_LARGE'
        ?t('The dashboard definition exceeds the 45,000-character limit.')
        :t('Make sure the JSON is a version 2 or 3 dashboard export.'));
    }
  }
  function confirmImport(){
    if(editing||busy||!importCandidate||!catalogState||catalogState.fallback||stored.length>=MAX_DASHBOARDS)return;
    if(inspectDashboardTemplate(importCandidate,catalogState.catalog).some(isDashboardTemplateBlocker))return;
    setDraft(importCandidate);setActive(importCandidate.id);setEditing(true);setWidgetSession(null);setLibraryOpen(false);
    setImportCandidate(null);setImportOpen(false);setImportJson('');setError('');
  }
  async function copyTemplate(){
    if(!dashboard)return;
    try{await copyToClipboard(exportDashboardTemplate(dashboard));setFeedback(t('Template copied. Import the JSON into the target workspace.'));}
    catch{setError(t('Could not copy the template. Check its size and your clipboard permissions.'));}
  }
  async function copyConfig(){
    if(!dashboard)return;
    try{
      await copyToClipboard(exportDashboard(dashboard));
      setFeedback(t('JSON configuration copied to the clipboard.'));
    }catch(cause){
      setError(cause instanceof Error && cause.message==='DASHBOARD_CONFIG_TOO_LARGE'
        ?t('The layout exceeds the 45,000-character limit. Reduce its content before exporting.')
        :t('Could not copy the JSON. Check your clipboard permissions.'));
    }
  }
  function addWidget(kind:WidgetKind){
    if(!editing||!draft||busy)return;
    if(draft.widgets.length>=MAX_WIDGETS)return setError(t('Up to 36 widgets per dashboard.'));
    const source = catalog.get(addSourceKey);
    const next=createWidgetDraft(kind,source);
    setFilterDraft(emptyFilter);
    setPreviewWidth('canvas');setWidgetSession({widget:next,adding:true});setEditorTab('data');setMobilePanel('fields');setLibraryOpen(false);
  }
  function widgetEditor(w:DashboardWidget){
    function change<K extends keyof DashboardWidget>(name:K,value:DashboardWidget[K]) {
      modifyWidget(w.id,{[name]:value});
    }
    function resize(width:number,height:number){
      changeWidget(w.id,item=>sizeWidgetDraft(item,width,height));
      setPreviewWidth('canvas');
    }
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
      {selected && !values.some(value => value.key === selected) && <option value={selected} disabled>{fieldLabel(source, selected)}{' ' + t('· Unavailable')}</option>}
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
          .slice(0, 60).sort((a,b) => a.localeCompare(b, locale))
        : [];
      return <>
        <input style={field} type={inputType} step={inputType === 'number' ? 'any' : undefined} value={value}
          maxLength={120} placeholder={placeholder} aria-label={placeholder} onChange={e=>onChange(e.target.value)}/>
        {sample.length>0&&<select style={{...field,marginTop:6}} aria-label={(t('Values found for') + ' ')+selectedField?.label}
          value={sample.includes(value)?value:''} onChange={e=>onChange(e.target.value)}>
          <option value="">{t('Choose one of the values found')}</option>
          {sample.map(item => <option key={item} value={item}>{item}</option>)}
        </select>}
      </>;
    }
    return <section className="omni-dashboard__config-fieldset" style={card} aria-label={t('Configure widget')}>
      <div className="omni-dashboard__editor-tabs" role="group" aria-label={t('Widget settings')}>{(['data','appearance','layout'] as const).map(tab=><button type="button" key={tab} aria-pressed={editorTab===tab} onClick={()=>setEditorTab(tab)}>{tab==='data'?(w.kind==='links'?t('Links'):t('Data')):tab==='appearance'?t('Style'):t('Size and position')}</button>)}</div>
      {editorTab==='appearance'?<AppearanceEditor kind={w.kind} query={w.query} appearance={w.appearance??defaultAppearance()} dark={dark} theme={theme} onChange={value=>change('appearance',value)} styles={{field,btn,muted}}/>:editorTab==='data'&&<>
      <label style={{fontSize:12}}>{t('Widget title')}<input style={field} value={w.title} maxLength={90}
        onChange={e=>change('title',e.target.value)}/></label>
      <label style={{fontSize:12}}>{t('Widget type')}<select style={field} value={w.kind==='table'?'bar':w.kind}
        onChange={e=>{
          const kind=e.target.value as WidgetKind;
          if(kind==='answers')modifyWidget(w.id,{kind,aggregation:'count',compare:false,
            groupBy:w.kind==='analysis'?w.query?.dimensions[0]??w.groupBy:w.groupBy});
          else if(kind==='links')modifyWidget(w.id,{kind,links:w.links?.length?w.links:[makeDashboardLink()]});
          else modifyWidget(w.id,{kind,...(kind==='analysis'?{query:w.query??defaultAnalysisQuery()}:{})});
        }}>{widgetTypes.map(k=><option key={k} value={k}>{t(WIDGET_LABELS[k])}</option>)}</select></label>
      {w.kind==='text'?<label style={{fontSize:12}}>{t('Content')}<textarea style={{...field,minHeight:120}} value={w.text} maxLength={4000} onChange={e=>change('text',e.target.value)}/></label>:
      w.kind==='shortcut'?<label style={{fontSize:12}}>{t('HTTPS URL or internal path')}<input style={field} value={w.url} placeholder="/objects/supportCases" onChange={e=>change('url',e.target.value)}/></label>:
      w.kind==='links'?<DashboardLinkListEditor links={w.links??[]} onChange={links=>change('links',links)} styles={{field,btn,accent:accentInk}}/>:<>
        <label style={{fontSize:12}}>{t('Twenty object')}<select style={field} value={w.source} disabled={!catalogState||catalogState.fallback} onChange={e=>{
          const next = catalog.get(e.target.value);
          if (!next) return;
          setFilterDraft(emptyFilter);setAddSource(next.key);
          changeWidget(w.id,previous=>changeWidgetSource(previous,source,next));
        }}>
          {!source && <option value={w.source} disabled>{w.source}{' ' + t('· Unavailable')}</option>}
          {availableSources.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}
        </select></label>
        {w.kind==='analysis'?<AnalysisEditor query={w.query??defaultAnalysisQuery()} fields={fields}
          appearance={appearanceWithDashboardTheme(w,theme)??defaultAppearance()} dark={dark} onChange={value=>change('query',value)} styles={{field,btn,muted}}/>:
          w.kind==='answers'?<label style={{fontSize:12}}>{t('Response field')}<select aria-label={t('Response field')} style={field} value={w.groupBy}
            onChange={e=>{const group=e.target.value;changeWidget(w.id,previous=>changeWidgetGrouping(previous,group,source));}}>
            <option value="">{t('Select a field')}</option>{optionsFor(fields,w.groupBy)}</select></label>:<>
        <label style={{fontSize:12}}>{t('Calculation')}<select style={field} value={w.aggregation} onChange={e=>change('aggregation',e.target.value as DashboardWidget['aggregation'])}>
          {aggregationOptions.map(value => <option key={value} value={value}>{t(CALCULATIONS[value])}</option>)}</select></label>
        {NUMERIC.includes(w.aggregation)&&<label style={{fontSize:12}}>{t('Calculation field')}<select style={field} value={w.valueField}
          onChange={e=>change('valueField',e.target.value)}><option value="">{t('Select a field')}</option>{optionsFor(w.aggregation==='distinct'?fields:numeric,w.valueField)}</select></label>}
        {w.aggregation==='ratio'&&<>
          <label style={{fontSize:12}}>{t('Percentage field')}<select style={field} value={w.ratioField}
            onChange={e=>modifyWidget(w.id,{ratioField:e.target.value,ratioValue:''})}>
            <option value="">{t('Select a field')}</option>{optionsFor(fields,w.ratioField)}</select></label>
          <label style={{fontSize:12}}>{t('Value to match')}{valueInput(w.ratioField,w.ratioValue,value=>change('ratioValue',value),t('Percentage value'))}</label>
        </>}
        {['bar','donut','table'].includes(w.kind)&&<label style={{fontSize:12}}>{t('Group by')}<select style={field} value={w.groupBy} onChange={e=>{
          const group=e.target.value;
          changeWidget(w.id,previous=>changeWidgetGrouping(previous,group,source));
        }}>
          <option value="">{t('No groups')}</option>{optionsFor(fields,w.groupBy)}</select></label>}
        </>}
        {timeChart&&<label style={{fontSize:12}}>{t('Reference date')}<select style={field} value={w.dateField}
          onChange={e=>change('dateField',e.target.value)}><option value="">{t('Select a field')}</option>{optionsFor(dates,w.dateField)}</select></label>}
        {timeChart&&<label className="omni-dashboard__comparison-field">
          <input type="checkbox" checked={w.compare} disabled={!w.dateField} onChange={e=>change('compare',e.target.checked)}/>
          <span>{t('Compare with previous period')}{w.compare&&(w.periodOverride??queryPeriod).key==='all'&&
            <small>{t('Choose a date range to see the comparison.')}</small>}</span>
        </label>}
        <details key={'period-'+w.id}><summary>{timeChart||w.kind==='analysis'||w.kind==='answers'?t('Widget period'):t('Period and comparison')}</summary><div style={{display:'grid',gap:12}}>
        {!timeChart&&<label style={{fontSize:12}}>{t('Reference date')}<select style={field} value={w.dateField}
          onChange={e=>change('dateField',e.target.value)}><option value="">{t('No date')}</option>{optionsFor(dates,w.dateField)}</select></label>}
        <label style={{fontSize:12}}>{t('Date filter')}<select style={field} value={w.periodOverride?.key??'inherit'} onChange={e=>change('periodOverride',e.target.value==='inherit'?null:{key:e.target.value as Period['key']})}>
          <option value="inherit">{t('Inherit from dashboard')}</option>{PERIOD_KEYS.filter(k=>k!=='custom').map(k=><option key={k} value={k}>{t(PERIOD_LABELS[k])}</option>)}</select></label>
        {!timeChart&&w.kind!=='analysis'&&w.kind!=='answers'&&<label style={{display:'flex',alignItems:'center',gap:7,fontSize:12}}>
          <input type="checkbox" checked={w.compare} onChange={e=>change('compare',e.target.checked)}/>{t('Compare with previous period')}</label>}
        </div></details>
        <details key={'filters-'+w.id}><summary>{t('Widget filters')}{w.filters.length?' ('+w.filters.length+')':''}</summary>
        <div className="omni-dashboard__filter-editor" aria-label={t('Widget filters')}>
          {w.filters.length > 1 && <p style={{ margin: 0, color: muted, fontSize: 12 }}>{t('Records must match all filters.')}</p>}
          {w.filters.length > 0 && <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {w.filters.map((filter, index) => {
              const name = fieldLabel(source, filter.field);
              const definition = source?.fields.get(filter.field);
              const condition = filterConditions[definition?.kind === 'array' ? 'array' : 'scalar'][filter.operator];
              return <li key={index} style={{ display: 'grid', gap: 4, fontSize: 12, paddingBlock: 8, borderBottom: '1px solid ' + border }}>
                <strong style={{ overflowWrap: 'anywhere' }}>{name}</strong>
                <span style={{ color: muted, overflowWrap: 'anywhere' }}>{t(condition)} {displayDashboardValue(definition, filter.value)}</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button style={{ ...btn, padding: '5px 9px' }} type="button" aria-label={(t('Edit filter for') + ' ') + name}
                    onClick={() => setFilterDraft({ ...filter, index })}>{t('Edit')}</button>
                  <button style={{ ...btn, padding: '5px 9px' }} type="button" aria-label={(t('Remove filter for') + ' ') + name}
                    onClick={() => removeFilter(index)}>{t('Remove')}</button>
                </div>
              </li>;
            })}
          </ul>}
          {showFilterEditor ? <div className="omni-dashboard__filter-editor">
            <label className="omni-dashboard__filter-field" style={filterLabel}>{t('Field')}<select style={field} value={filterDraft.field} aria-label={t('Filter field')}
                onChange={e => setFilterDraft({ ...filterDraft, field: e.target.value, value: '' })}>
                <option value="">{t('Select a field')}</option>{optionsFor(fields, filterDraft.field)}
              </select>
            </label>
            <fieldset style={{ margin: 0, padding: 0, border: 0, minWidth: 0 }}>
              <legend style={{ ...filterLabel, padding: 0, marginBottom: 5 }}>{t('Condition')}</legend>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }}>
                {filterModes.map(([operator, label]) => <label className="omni-dashboard__filter-mode" key={operator}
                  style={{ ...btn, borderColor: operator === filterDraft.operator ? accent : border }}>
                  <input type="radio" name={filterModeName} checked={operator === filterDraft.operator} style={{ accentColor: accent }}
                    onChange={() => setFilterDraft({ ...filterDraft, operator })} />{t(label)}
                </label>)}
              </div>
              {filterDraft.operator === 'neq' && <p style={{ margin: '6px 0 0', color: muted, fontSize: 12 }}>{t('Records with a blank value for this field are also included.')}</p>}
            </fieldset>
            <div className="omni-dashboard__filter-field">
              <span style={filterLabel}>{t('Value')}</span>
              {selectedFilterField ? valueInput(filterDraft.field, filterDraft.value,
                value => setFilterDraft({ ...filterDraft, value }), t('Exact value')) :
                <select style={field} aria-label={t('Exact value')} disabled><option>{t('Select a field first')}</option></select>}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button style={canApplyFilter ? primary : btn} type="button" disabled={!canApplyFilter} onClick={applyFilter}>
                {filterIndex === undefined ? t('Add filter') : t('Apply changes')}
              </button>
              {filterIndex !== undefined && <button style={btn} type="button" onClick={() => setFilterDraft(emptyFilter)}>{t('Cancel')}</button>}
            </div>
          </div> : <p style={{ margin: 0, color: muted, fontSize: 12 }}>{t('You can apply up to') + ' '}{MAX_WIDGET_FILTERS}{' ' + t('filters.')}</p>}
        </div></details>
      </>}
      </>}
      {editorTab==='layout'&&<>
      <strong style={{fontSize:13}}>{t('Widget size')}</strong>
      <WidgetSizePicker widget={w} onResize={resize}/>
      <p className="omni-dashboard__analysis-hint">{t('Sizes use desktop columns and rows. On smaller screens the layout adapts automatically.')}</p>
      {widgetSession?.adding&&newSlot&&<p style={{margin:0,fontSize:12,color:muted}}>{t('The widget will go in the first available position.')} {slotLabel({...w,position:newSlot})}</p>}
      <div className="omni-dashboard__field-pairs">
        <label style={{fontSize:12}}>{t('Width')}<select style={field} value={w.width} onChange={e=>resize(Number(e.target.value),w.height)}>
          {WIDTHS.map(n=><option key={n} value={n}>{n}/12</option>)}</select></label>
        <label style={{fontSize:12}}>{t('Height')}<select style={field} value={w.height} onChange={e=>resize(w.width,Number(e.target.value))}>
          {Array.from({length:11},(_,i)=>i+2).map(n=><option key={n} value={n}>{n}{' ' + t('rows')}</option>)}</select></label>
        {!widgetSession?.adding&&<label style={{fontSize:12}}>{t('Starting column')}<select style={field} value={(w.position?.x??0)+1} onChange={e=>change('position',{x:Number(e.target.value)-1,y:w.position?.y??0})}>
          {Array.from({length:GRID_COLUMNS-w.width+1},(_,i)=>i+1).map(n=><option key={n} value={n}>{n}</option>)}</select></label>}
        {!widgetSession?.adding&&<label style={{fontSize:12}}>{t('Starting row')}<select style={field} value={(w.position?.y??0)+1} onChange={e=>change('position',{x:w.position?.x??0,y:Number(e.target.value)-1})}>
          {Array.from({length:Math.min(MAX_LAYOUT_ROWS-w.height+1,canvasBottom+12)},(_,i)=>i+1).map(n=><option key={n} value={n}>{n}</option>)}</select></label>}
      </div>
      {heightLayout&&heightLayout.widgets.some((item,i)=>item.position?.y!==draft!.widgets[i].position?.y)&&
        <p className="omni-dashboard__analysis-hint" role="status">{t('Widgets below will move to fit the new height.')}</p>}
      {draft&&widgetConflict&&<LayoutConflict draft={draft} box={w} onAccept={box=>change('position',box.position)}/>}
      </>}
      {!widgetSession?.adding&&<div className="omni-dashboard__widget-actions">
        <button type="button" style={btn} aria-label={(t('Duplicate') + ' ')+w.title} disabled={busy||!draft||draft.widgets.length>=MAX_WIDGETS} onClick={()=>{
          const copy={...w,id:newId(),position:undefined,title:(t('{title} (copy)', { title: w.title })).slice(0,90)};
          setWidgetSession({widget:copy,adding:true});setEditorTab('data');setMobilePanel('fields');setFilterDraft(emptyFilter);
        }}>{t('Duplicate')}</button>
        <button type="button" style={{...btn,color:'var(--omni-danger)'}} aria-label={(t('Delete') + ' ')+w.title} disabled={busy} onClick={()=>{
          mutate(d=>({...d,widgets:d.widgets.filter(item=>item.id!==w.id)}));closeInspector();
        }}>{t('Delete')}</button>
      </div>}
    </section>;
  }

  const previewTitle = widget ? renderWidgetTitle(widget) : null;
  const pendingCommand=dashboard&&confirmation?.id===dashboard.id?confirmation:null;
  if(previewing&&dashboard)return <div style={{...basic,minWidth:0}}>
    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap',paddingBlock:12,paddingInline:embedded?0:ui.pagePadding,borderBottom:'1px solid '+border,marginBottom:embedded?16:0,overflowWrap:'anywhere'}}>
      <div><strong style={{fontSize:13}}>{t('Customer view')}</strong><p style={{fontSize:12,color:muted,margin:'4px 0 0'}}>{t('Preview using your current session permissions. Save or publish changes from the editor.')}</p></div>
      <button type="button" style={btn} onClick={()=>setPreviewing(false)}>{t('Back to Studio')}</button>
    </div>
    <DashboardViewer previewDashboard={dashboard} embedded={embedded}/>
  </div>;

  const swapTarget=gesturePreview?.swapWith;
  const swapSource=swapTarget&&canvasWidgets.find(w=>w.id===dragBox?.id);
  const sameSize=swapSource&&swapTarget&&swapSource.width===swapTarget.width&&swapSource.height===swapTarget.height;
  const dropMarker=gesturePreview&&dragBox&&<div className="omni-dashboard__drop" role="status"
    data-blocked={gesturePreview.blockedBy?'true':'false'} style={narrowDrag?undefined:gridArea(dragBox)} data-resizing={resizing?'true':'false'}>
    <div>
      <strong>{gesturePreview.blockedBy?t('Occupied by “{title}”.',{title:gesturePreview.blockedBy.title})
        :swapTarget?(sameSize?t('Swap with “{title}”',{title:swapTarget.title})
        :t('Swap position and size with “{title}”',{title:swapTarget.title})):dragBox.title}</strong>
      <span>{slotLabel(dragBox)} · {dragBox.width} × {dragBox.height}</span>
      <span>{t('Esc to cancel')}</span>
    </div>
  </div>;
  return <div className="omni-dashboard" style={pageStyle} onKeyDown={event=>{
    if(!editing||busy||widget||confirmation||libraryOpen||event.defaultPrevented)return;
    if(event.key==='Escape'&&gesture.current){event.preventDefault();clearGesture();return;}
    if(!(event.ctrlKey||event.metaKey)||event.altKey||!event.key)return;
    const target=event.target as HTMLElement;
    if(target.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(target.tagName))return;
    const key=event.key.toLowerCase();
    if(key!=='z'&&key!=='y')return;
    event.preventDefault();
    changeHistory(key==='y'||event.shiftKey?'redo':'undo');
  }}>
    <style>{dashboardStyles}</style>
    <div hidden={!pendingCommand} style={{display:pendingCommand?'block':'none'}}>
      {pendingCommand&&<DashboardConfirmation title={t(confirmationCopy[pendingCommand.action].title)}
        description={t(confirmationCopy[pendingCommand.action].description)}
        confirmLabel={t(confirmationCopy[pendingCommand.action].confirmLabel)}
        cancelLabel={t(confirmationCopy[pendingCommand.action].cancelLabel)} styles={{card,btn,primary,muted}} onConfirm={confirmCommand} onCancel={cancelConfirmation}/>}
    </div>
    <div hidden={Boolean(pendingCommand)} style={{display:pendingCommand?'none':'contents'}}>
    <div hidden={Boolean(widget)} style={{display:widget?'none':'contents'}}>
    <header className="omni-dashboard__toolbar" data-editing={editing?'true':'false'} data-studio="true">
      <div className="omni-dashboard__title">
        <h1>{dashboard?.title||t('Dashboards')}</h1>
        {editing&&<span role="status" style={{fontSize:12,color:muted}}>{dirty?t('Unsaved changes'):t('Saved')}</span>}
        {dashboard?.description&&<p style={{fontSize:13,color:muted,margin:'4px 0 0'}}>{dashboard.description}</p>}
      </div>
      <div className="omni-dashboard__tools" data-editing={editing?'true':'false'}>
        {editing&&draft?<>
          <button type="button" ref={addButton} style={btn} disabled={busy||draft.widgets.length>=MAX_WIDGETS} aria-expanded={libraryOpen}
            onClick={()=>{clearGesture();setOverview(null);setToolsOpen(false);setLibraryOpen(v=>!v);}}><DashboardIcon name="add"/>{t('Add widget')}</button>
          <div className="omni-dashboard__history" role="group" aria-label={t('History')}>
            <button type="button" aria-label={t('Undo')} aria-keyshortcuts="Control+z Meta+z" title={t('Undo')+' (Ctrl/⌘ Z)'} disabled={busy||!history.past.length} onClick={()=>changeHistory('undo')}><DashboardIcon name="undo"/></button>
            <button type="button" aria-label={t('Redo')} aria-keyshortcuts="Control+Shift+z Meta+Shift+z" title={t('Redo')+' (Ctrl/⌘ Shift Z)'} disabled={busy||!history.future.length} onClick={()=>changeHistory('redo')}><DashboardIcon name="redo"/></button>
          </div>
          <button type="button" style={btn} aria-label={t('Dashboard settings')} title={t('Dashboard settings')} aria-expanded={toolsOpen} onClick={()=>{setToolsOpen(v=>!v);setLibraryOpen(false);}}>{t('Settings')}</button>
          <button type="button" ref={commandButton} style={btn} onClick={cancelEdit} disabled={busy}>{t('Exit')}</button>
          <button type="button" style={primary} onClick={()=>void save()} disabled={busy||!dirty||overview?.preview===draft}>{busy?t('Saving…'):t('Save changes')}</button>
        </>:<>
          <button type="button" ref={commandButton} style={btn} aria-expanded={toolsOpen} onClick={()=>setToolsOpen(v=>!v)}>{t('Options')}</button>
          <button type="button" style={primary} onClick={dashboard?startEdit:()=>void createNew()} disabled={loading||busy||!!loadError}><DashboardIcon name={dashboard?'edit':'add'}/>{dashboard?t('Edit layout'):t('Create dashboard')}</button>
        </>}
      </div>
      {!libraryOpen&&renderContext(
        <button type="button" style={btn} disabled={busy||loading} onClick={()=>{clearGesture();setPreviewing(true);}}>{t('Customer view')}</button>
      )}
    </header>
    {errors}
    {editing&&catalogState?.fallback&&<p role="status" style={{fontSize:12,color:muted}}>{t('Could not check catalog permissions. You can review the configuration. To query the data, first refresh the catalog successfully.')}</p>}
    {feedback&&<div role="status" style={{fontSize:12,color:muted}}>{feedback}</div>}
    <div hidden={!toolsOpen} style={{display:toolsOpen?'block':'none'}}>
      {toolsOpen&&<section className="omni-dashboard__options" aria-label={editing?t('Dashboard settings'):t('Dashboard options')} style={card}>
        {editing&&dashboard?<>
          <label style={{fontSize:12,flex:'1 1 180px'}}>{t('Dashboard title')}<input style={field} value={dashboard.title} maxLength={90} onChange={e=>mutate(d=>({...d,title:e.target.value}))}/></label>
          <label style={{fontSize:12,flex:'2 1 240px'}}>{t('Description')}<input style={field} value={dashboard.description} maxLength={240} onChange={e=>mutate(d=>({...d,description:e.target.value}))}/></label>
          <label style={{fontSize:12}}><input type="checkbox" checked={dashboard.isDefault} onChange={e=>mutate(d=>({...d,isDefault:e.target.checked}))}/>{' ' + t('Default')}</label>
        </>:<>
          {stored.length>1&&<label style={{display:'grid',gap:4,fontSize:12}}>{t('Switch dashboard')}<select style={field} value={selection??''} disabled={loading||busy}
              onChange={e=>{setToolsOpen(false);setActive(e.target.value);setDraft(null);setFeedback('');setLinkHelp(null);setPublishId(null);setExploration({dashboardId:'',filters:[]});setViewPeriod(undefined);setViewComparison(undefined);}}>
              {stored.map(row=><option key={row.dashboard.id} value={row.dashboard.id}>{row.dashboard.title}</option>)}
            </select>
          </label>}
          <div onClick={()=>setToolsOpen(false)} className="omni-dashboard__option-actions">
            <button style={btn} onClick={()=>void createNew()} disabled={editing||loading||busy||!!loadError}>{t('New dashboard')}</button>
            <button style={btn} onClick={()=>void createNew(true)} disabled={editing||!dashboard||busy||loading||!!loadError}>{t('Duplicate')}</button>
            <button style={btn} onClick={()=>dashboard&&setConfirmation({action:'archive',id:dashboard.id})} disabled={editing||!selected||!selected.settingId||busy||loading||!!loadError}>{t('Archive')}</button>
            <button style={btn} onClick={copyConfig} disabled={!dashboard}>{t('Copy JSON')}</button>
            <button style={btn} onClick={()=>dashboard&&setConfirmation({action:'template',id:dashboard.id})} disabled={!dashboard||busy}>{t('Copy template')}</button>
            {enableMigration&&<button style={btn} onClick={()=>void migrateLegacy()} disabled={busy||editing||loading}>{t('Migrate legacy dashboards')}</button>}
            {enableLinks&&<button style={primary} type="button" aria-expanded={publishId===dashboard?.id} onClick={()=>{if(dashboard){setLinkHelp(null);setImportOpen(false);setPublishId(current=>current===dashboard.id?null:dashboard.id);}}} disabled={!dashboard||editing||busy||loading||!!loadError||selected?.storage!=='dedicated'}>{t('Publish to menu')}</button>}
            {enableLinks&&<button style={btn} onClick={()=>{setPublishId(null);void copyDashboardLink();}} disabled={!dashboard||editing||busy||selected?.storage!=='dedicated'}>{t('Copy view link')}</button>}
            <button style={btn} onClick={()=>{setPublishId(null);setImportCandidate(null);setImportOpen(v=>!v);}} disabled={editing||loading||busy||!!loadError}>{t('Import')}</button>
        </div></>}
      </section>}
    </div>
    {enableLinks&&<div hidden={!showPublication} style={{display:showPublication?'contents':'none'}}>
      {/* Keep the panel in its own host element so Twenty removes its only child when Studio closes it. */}
      {showPublication&&dashboard&&<DashboardPublishPanel key={dashboard.id} dashboard={dashboard} onClose={()=>setPublishId(null)} styles={{card,field,btn,primary,muted,accent:accentInk}}/>}
    </div>}
    {enableLinks&&linkHelp&&dashboard?.id===linkHelp.id&&!editing&&<section style={{...card,display:'flex',flexDirection:'column',gap:8}} aria-label={t('Dashboard shortcut')}>
      <strong style={{fontSize:13}}>{t('Main menu shortcut')}</strong>
      <p style={{fontSize:12,color:muted,margin:0,lineHeight:1.6}}>{t('Copy this link. In the Twenty sidebar, go to Edit menu → Add → Link. Give the link a name and place it at the top level or in a folder. Each dashboard has its own link and will continue to open with its saved data.')}</p>
      <input aria-label={t('Direct link to the dashboard')} readOnly value={linkHelp.url}
        style={{...field,fontSize:11}}/>
      <div><button style={primary} onClick={()=>void copyDashboardLink()}>{t('Copy link to this dashboard')}</button></div>
    </section>}
    {importOpen&&!editing&&(importCandidate?<DashboardTemplateReview key={importCandidate.id} dashboard={importCandidate} catalog={catalogState&&!catalogState.fallback?catalogState.catalog:null} onChange={setImportCandidate} onConfirm={confirmImport} onCancel={()=>setImportCandidate(null)} onRetry={resetData} styles={{card,field,btn,primary,muted}}/>:<section className="omni-dashboard__panel" style={card}><strong style={{fontSize:16}}>{t('Import dashboard or template')}</strong>
      {/* Keep one excess character so the browser cannot truncate an oversized paste into an accepted import. */}
      <label style={{fontSize:12}}>{t('JSON configuration')}<textarea aria-label={t('JSON configuration')} value={importJson} onChange={e=>setImportJson(e.target.value)} maxLength={MAX_DASHBOARD_IMPORT_LENGTH+1} style={{...field,minHeight:110,marginTop:5}} placeholder={t('Paste the exported JSON')}/></label>
      {importJson.length>MAX_DASHBOARD_IMPORT_LENGTH&&<p role="alert">{t('The copy exceeds the {limit}-character limit. Paste an export with less indentation.', { limit: MAX_DASHBOARD_IMPORT_LENGTH.toLocaleString(locale) })}</p>}
      <p style={{fontSize:12,color:muted,margin:0}}>{t('A copy will be created. First, we\'ll review the workspace fields and objects.')}</p>
      <div><button style={primary} disabled={!importJson.trim()||importJson.length>MAX_DASHBOARD_IMPORT_LENGTH} onClick={importConfig}>{t('Review template')}</button></div>
    </section>)}
    {loading&&<p role="status" style={{fontSize:12,color:muted}}>{t('Loading dashboards…')}</p>}
    {!loading&&!loadError&&!dashboard&&<section style={card}>
      <h2 style={{fontSize:17,marginTop:0}}>{t('Create your first dashboard')}</h2>
      <p style={{fontSize:13,color:muted}}>{t('Create a blank dashboard or use a template with conversation, automation, channel, and quality metrics.')}</p>
      <button type="button" style={primary} disabled={busy} onClick={()=>{if(busy)return;const initial=defaultDashboard();setDraft(initial);setActive(initial.id);setEditing(true);}}>{t('Create overview')}</button>
    </section>}
    <div hidden={!editing||!libraryOpen} style={{display:editing&&libraryOpen?'block':'none'}}>
      {editing&&libraryOpen&&<WidgetGallery sources={availableSources} sourceKey={addSourceKey} onSource={setAddSource} onAdd={addWidget}
        onClose={()=>setLibraryOpen(false)} ready={Boolean(catalogState&&!catalogState.fallback&&availableSources.length)} disabled={busy||!dashboard||dashboard.widgets.length>=MAX_WIDGETS}
        field={field} btn={btn} card={card} accent={accentInk}/>}
    </div>
    <div hidden={!dashboard||libraryOpen||Boolean(widget)} style={{display:dashboard&&!libraryOpen&&!widget?'block':'none'}}>
      {dashboard&&!libraryOpen&&!widget&&<div className="omni-dashboard__canvas">
        {editing&&overview&&draft?<DashboardOverview draft={draft} initialId={overview.id}
          showingRows={overview.preview===draft} onPreview={preview=>setOverview({preview})}
          onApply={next=>mutate(d=>d===draft?next:d)} onClose={()=>{restoreArrangeFocus.current=true;setOverview(null);}}/>:<>
        {editing&&!positionTool&&canvasWidgets.length>0&&<div className="omni-dashboard__layout-helper">
          <button type="button" ref={arrangeButton} style={btn} onClick={()=>arrange()}><DashboardIcon name="arrange"/>{t('Arrange widgets')}</button>
          <div role="status">{canvasNotice||<>
            <span className="omni-dashboard__layout-desktop">{t('Drag the title to move or swap widgets. Drag the bottom edge to adjust height.')}</span>
            <span className="omni-dashboard__layout-mobile">{t('Drag the handle onto another widget to swap. Tap the corner to resize.')}</span>
          </>}</div>
        </div>}
        <div hidden={!positionTool} style={{display:positionTool?'block':'none',position:'sticky',top:0,zIndex:4}}>
          {positionTool&&canvasControls&&draft&&<DashboardCanvasControls draft={draft}
            onArrange={()=>arrange(positionTool.id)} onPlace={box=>mutate(d=>replaceCanvasWidget(d,box))} widget={positionTool} mode={canvasControls.mode}
            first={positionTool.id===canvasWidgets[0].id} last={positionTool.id===canvasWidgets[canvasWidgets.length-1].id}
            onInsert={index=>mutate(d=>insertCanvasWidget(d,positionTool.id,index))}
            onStep={direction=>mutate(d=>stepCanvasWidget(d,positionTool.id,direction))}
            onResize={(width,height)=>mutate(d=>resizeCanvasWidget(d,positionTool.id,width,height))}
            onInspect={()=>selectWidget(positionTool.id,'layout')} onClose={()=>{
              setCanvasControls(null);
              handleRefs.current.get(canvasControls.mode+':'+positionTool.id)?.focus?.({preventScroll:true});
            }}/>}
        </div>
        <div ref={gridRef} className="omni-dashboard__grid" data-editing={editing?'true':'false'} data-dragging={gesturePreview?'true':'false'}
          style={{display:'grid',position:'relative',paddingBottom:gesture.current?.dragged&&!narrowDrag&&!resizing?GRID_ROW_HEIGHT+GRID_GAP:undefined,gridTemplateColumns:'repeat(var(--omni-dashboard-columns, 12), minmax(0, 1fr))',gridAutoRows:`var(--omni-dashboard-auto-rows, ${GRID_ROW_HEIGHT}px)`,gap:GRID_GAP,alignItems:'stretch'}}
          onPointerLeave={()=>{if(gesture.current&&!gesture.current.captured)clearGesture();}}
          onPointerMove={e=>trackGesture(e.clientX,e.clientY,e.pointerId)}
          onPointerUp={e=>{trackGesture(e.clientX,e.clientY,e.pointerId);finishGesture(e.pointerId);}}
          onPointerCancel={e=>{if(gesture.current?.pointerId===e.pointerId)clearGesture();}}
          onLostPointerCapture={e=>{if(gesture.current?.pointerId===e.pointerId)clearGesture();}}
          onKeyDown={e=>{if(e.key==='Escape'&&(gesture.current||canvasControls)){e.preventDefault();clearGesture();}}}>
          {/* Remote DOM keeps an existing host tile at each slot while layout positions change. */}
          {canvasWidgets.map((original,slot)=>{
            const w=previewTiles?.get(original.id)??original;
            const target=gesturePreview?.swapWith?.id===w.id;
            const showInline=narrowDrag&&((resizing&&dragBox?.id===w.id)||target);
            const appearance=normalizeAppearance(w.appearance);
            const title = editing ? null : renderWidgetTitle(w);
            return <section key={slot} className="omni-dashboard__widget" data-pairing={pairs[slot]} data-kind={w.kind} data-short={w.height===2?'true':'false'}
              data-selected={canvasControls?.id===w.id||dragBox?.id===w.id?'true':'false'} data-gesture={dragBox?.id===w.id?'true':'false'}
              data-shifted={w.position?.y!==original.position?.y?'true':'false'}
              data-swap={target?'true':'false'}
              style={{...tileStyle(w),
                gridColumn:'var(--omni-dashboard-column, '+(w.position!.x+1)+' / span '+w.width+')',
                gridRow:'var(--omni-dashboard-row, '+(w.position!.y+1)+' / span '+w.height+')',
                minHeight:'var(--omni-dashboard-min-height, 0px)',
              }}>
              <div className="omni-dashboard__tile-body" {...(!editing && textScrollProps(w))}>
                {(editing||title)&&<div className="omni-dashboard__widget-header">
                  {editing&&<button type="button" className="omni-dashboard__handle" ref={node=>bindHandle(w.id,'move',node)}
                    aria-expanded={canvasControls?.id===w.id&&canvasControls.mode==='move'}
                    style={{...btn,background:'transparent',padding:3,minWidth:28,minHeight:28,cursor:'grab',borderColor:'transparent',color:muted}}
                    disabled={busy} aria-label={t('Move {title}. Use the arrow keys to position it.', { title: w.title })} title={t('Move widget')}
                    onPointerDown={e=>startGesture(e,w.id,'move')} onClick={e=>openCanvasControls(w.id,'move',e.detail)}
                    onKeyDown={e=>{if(changeByKeyboard(w.id,e.key,'move'))e.preventDefault();}}>
                    <DashboardIcon name="grip"/>
                  </button>}
                  {editing?<button type="button" className="omni-dashboard__widget-title" title={(t('Configure') + ' ')+w.title}
                    aria-label={(t('Configure') + ' ')+w.title} ref={node=>{if(node)widgetTitleRefs.current.set(w.id,node);else widgetTitleRefs.current.delete(w.id);}}
                    style={{padding:0,background:'transparent',color:'inherit',border:0,cursor:'pointer',fontSize:Math.min(16,appearance.titleSize+1),fontWeight:650}}
                    onPointerDown={e=>{
                      if(e.pointerType!=='touch')startGesture(e,w.id,'move');
                      else suppressClick.current=false;
                    }}
                    onClick={e=>{
                      if(suppressClick.current&&e.detail!==0){suppressClick.current=false;return;}
                      selectWidget(w.id);
                    }}><span>{w.title}</span></button>
                    :title}
                  {editing&&<button title={t('Edit widget')} aria-label={(t('Edit widget') + ' ')+w.title} type="button"
                    className="omni-dashboard__widget-gear" style={{...btn,background:'transparent',color:muted,padding:4,minWidth:28,minHeight:28,borderColor:'transparent'}}
                    onClick={()=>selectWidget(w.id)}><DashboardIcon name="edit"/></button>}
                </div>}
                <div className="omni-dashboard__widget-space omni-chart-slot" {...(editing && textScrollProps(w))}>
                  <Fragment key={w.id}>{renderChart(w)}</Fragment>
                </div>
              </div>
              {editing&&<button type="button" className="omni-dashboard__handle omni-dashboard__height"
                aria-expanded={canvasControls?.id===w.id&&canvasControls.mode==='resize'}
                title={t('Height')} aria-label={t('Height')+' · '+w.title} disabled={busy}
                onPointerDown={e=>startGesture(e,w.id,'resize',true)}
                onClick={e=>openCanvasControls(w.id,'resize',e.detail)}
                onKeyDown={e=>{if((e.key==='ArrowUp'||e.key==='ArrowDown')&&changeByKeyboard(w.id,e.key,'resize'))e.preventDefault();}}/>}
              {editing&&<button type="button" title={t('Resize')}
                aria-expanded={canvasControls?.id===w.id&&canvasControls.mode==='resize'}
                aria-label={t('Resize {title}. Use the arrow keys or choose a size.', { title: w.title })} className="omni-dashboard__handle"
                ref={node=>bindHandle(w.id,'resize',node)} disabled={busy}
                style={{...btn,background:'transparent',position:'absolute',right:1,bottom:1,minWidth:27,minHeight:27,padding:3,borderColor:'transparent',cursor:'nwse-resize',color:muted}}
                onPointerDown={e=>startGesture(e,w.id,'resize')} onClick={e=>openCanvasControls(w.id,'resize',e.detail)}
                onKeyDown={e=>{if(changeByKeyboard(w.id,e.key,'resize'))e.preventDefault();}}>
                <DashboardIcon name="resize"/>
              </button>}
              {showInline&&dropMarker}
            </section>;
          })}
          {!narrowDrag&&dropMarker}
          {editing&&<span ref={scrollAnchor} tabIndex={-1} className="omni-dashboard__scroll-anchor"/>}
          {!canvasWidgets.length&&<div style={{...card,gridColumn:'1 / -1',gridRow:'span 3',padding:24,textAlign:'center'}}>
            <h2 style={{fontSize:17,margin:'0 0 8px'}}>{editing?t('Add your first widget'):t('This dashboard has no content yet')}</h2>
            {editing&&<button type="button" style={btn} onClick={()=>setLibraryOpen(true)}>{t('Open widget library')}</button>}
          </div>}
        </div>
        </>}
      </div>}
    </div>
    </div>
    <div hidden={!widget} style={{display:widget?'block':'none',minWidth:0}}>
      {widget&&widgetSession&&<section aria-label={t('Widget editor')} className="omni-dashboard__editor">
        <header className="omni-dashboard__config-bar">
          <div className="omni-dashboard__editor-heading">
            <button type="button" className="omni-dashboard__back" aria-label={t('Back to canvas')} title={t('Back to canvas')}
              onClick={closeInspector}><DashboardIcon name="back"/></button>
            <h2 ref={inspectorHeading} tabIndex={-1}>{widgetSession.adding?t('New widget'):t('Edit widget')}</h2>
          </div>
          <div className="omni-dashboard__tools">
            <button type="button" style={btn} onClick={closeInspector}>{t('Cancel')}</button>
            <button type="button" style={primary} disabled={!widget.title.trim()||(widget.kind==='answers'&&!widget.groupBy)||Boolean(linkProblem)||Boolean(widgetConflict)||noSpace}
              onClick={applyWidget}>{widgetSession.adding?t('Add to dashboard'):t('Apply to dashboard')}</button>
          </div>
          <div className="omni-dashboard__mobile-panels" role="group" aria-label={t('Editor panel')}>
            <button type="button" aria-pressed={mobilePanel==='fields'} onClick={()=>setMobilePanel('fields')}>{t('Configure')}</button>
            <button type="button" aria-pressed={mobilePanel==='preview'} onClick={()=>setMobilePanel('preview')}>{t('Preview')}</button>
          </div>
        </header>
        {error&&<p role="alert" style={{color:dark?'#FFA2A2':'#B53745',margin:0}}>{error}</p>}
        {noSpace&&<p role="alert" style={{color:'var(--omni-danger)'}}>{t('Choose a smaller size.')}</p>}
        {widgetConflict&&editorTab!=='layout'&&<button type="button" style={btn} onClick={()=>{setEditorTab('layout');setMobilePanel('fields');}}>{t('Resolve overlap in Size and position')}</button>}
        {linkProblem&&<p role="status"  style={{color:muted,margin:0,fontSize:13}}>{linkProblem}</p>}
        <div className="omni-dashboard__config" data-panel={mobilePanel} style={{colorScheme:dark?'dark':'light'}}>
          <div className="omni-dashboard__config-preview" data-width={previewWidth} style={{
            ['--omni-preview-width' as string]:`calc((100cqi + ${GRID_GAP}px) * ${widget.width} / ${GRID_COLUMNS} - ${GRID_GAP}px)`,
            ['--omni-preview-height' as string]:(widget.height*(GRID_ROW_HEIGHT+GRID_GAP)-GRID_GAP)+'px',
          }}>
            <div className="omni-dashboard__preview-meta">
              <div><h3>{t('Preview')}</h3>{widget.kind!=='links'&&<span>{t(PERIOD_LABELS[(widget.periodOverride??queryPeriod).key])}</span>}</div>
              <div className="omni-dashboard__preview-controls" role="group" aria-label={t('Preview width')}>
                <button type="button" aria-pressed={previewWidth==='canvas'} onClick={()=>setPreviewWidth('canvas')}>{t('Canvas')}</button>
                <button type="button" aria-pressed={previewWidth==='wide'} onClick={()=>setPreviewWidth('wide')}>{t('Wide')}</button>
                <button type="button" aria-pressed={previewWidth==='compact'} onClick={()=>setPreviewWidth('compact')}>{t('Compact')}</button>
              </div>
            </div>
            <div className="omni-dashboard__preview-plot" data-width={previewWidth} data-kind={widget.kind}
              data-short={widget.height===2?'true':'false'} style={tileStyle(widget)}>
              <div className="omni-dashboard__tile-body" {...textScrollProps(widget)}>
                {previewTitle}
                <div className="omni-dashboard__widget-space omni-chart-slot"><Fragment key={widget.id}>{renderChart(widget)}</Fragment></div>
              </div>
            </div>
          </div>
          {widgetEditor(widget)}
        </div>
      </section>}
    </div>
    </div>
  </div>;
}
