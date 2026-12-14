import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { t, useColorScheme, useLocale, useLocation } from 'twenty-sdk/front-component';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { surface as ui } from './surface-tokens.ts';
import { DashboardIcon } from './dashboard-icon.tsx';
import { dashboardStyles } from './dashboard-styles.ts';
import { ExplorationBar } from './dashboard-exploration-panel.tsx';
import { activeViewPeriod, mergeExplorationFilters, withExploration, type ExplorationState, type ViewPeriod } from '../lib/dashboard-exploration.ts';
import { referenceDates } from '../lib/dashboard-widget-draft.ts';
import { useWorkspaceAppearance, WorkspaceAppearanceBoundary } from './workspace-appearance-context.tsx';
import { workspaceAccentStyles } from '../lib/workspace-appearance.ts';
import { dashboardAccentText, DEFAULT_DASHBOARD_ACCENT } from '../lib/dashboard-theme.ts';
import { canvasOrder, responsivePairs, GRID_ROW_HEIGHT, GRID_GAP } from '../lib/dashboard-canvas.ts';
import { defaultAnalysisQuery, normalizeAppearance } from '../lib/dashboard-advanced-config.ts';
import { validateAnalysis } from '../lib/dashboard-advanced-analytics.ts';
import { limitDashboardReads, pendingDashboardPlans } from '../lib/dashboard-batch.ts';
import { createNativePlan, classifyNativeFailure, type NativePlan, type NativeDashboardResult } from '../lib/dashboard-native-analytics.ts';
import {
  PERIOD_LABELS, isDataWidget, periodFrom, layoutDashboard,
  type Source, type Dashboard, type DashboardWidget, type DashboardFilter, type Period, type StoredDashboard,
} from '../lib/dashboard-model.ts';
import { loadDashboards } from '../lib/dashboard-store.ts';
import { fetchWorkspaceDataset, workspaceDatasetFilter, workspaceWidgetFields, type Dataset } from '../lib/dashboard-analytics.ts';
import { builtinDashboardCatalog, loadDashboardCatalog, localizeDashboardCatalog, type DashboardCatalog, type DashboardSource } from '../lib/dashboard-metadata.ts';
import { readDashboardRequest, resolveDashboardSelection, type DashboardRequest } from '../lib/dashboard-links.ts';
import { DashboardVisualization } from '../front-components/dashboard-visualization.tsx';

const NO_FILTERS: ExplorationState['filters'] = [];
const DEFAULT_PERIOD: Period = {key:'30d'};
export const PERIOD_KEYS=Object.keys(PERIOD_LABELS) as Period['key'][];
export const NUMERIC=['sum','avg','min','max','distinct'];
type SourceResult = { signature: string; data?: Dataset; error?: string };
type NativeResult = { signature: string; result?: NativeDashboardResult; fallback?: boolean; error?: string };

function widgetDataMessage(widget: DashboardWidget, source: DashboardSource | undefined): string | undefined {
  if (!isDataWidget(widget.kind)) return undefined;
  if (!source || workspaceWidgetFields(widget).some(key => !source.fields.has(key))) {
    return t('You no longer have access to the object or one of its fields.');
  }
  if (widget.kind === 'line' || widget.kind === 'area' || widget.kind === 'hour' || widget.dateField) {
    if (!referenceDates([...source.fields.values()], widget.kind).some(field => field.key === widget.dateField)) {
      return widget.kind === 'hour' ? t('Select a date and time field.') : t('Select a reference date field.');
    }
  }
  if (widget.kind === 'analysis') return validateAnalysis(widget.query??defaultAnalysisQuery(),source);
  if (widget.kind === 'answers') return widget.groupBy ? undefined : t('Select the field whose responses you want to show.');
  if (widget.aggregation === 'ratio' && (!widget.ratioField || !widget.ratioValue)) return t('Select the field and value for the percentage.');
  if (widget.aggregation === 'distinct' && !widget.valueField) return t('Select a field to count its unique values.');
  if (NUMERIC.includes(widget.aggregation) && widget.aggregation !== 'distinct' && !['number','rating'].includes(source.fields.get(widget.valueField)?.kind??'')) {
    return t('Select a numeric field for this calculation.');
  }
  return undefined;
}


type ReaderOptions = {
  embedded: boolean;
  request?: DashboardRequest;
  previewDashboard?: Dashboard;
  studio?: {
    draft: Dashboard | null;
    editing: boolean;
    previewing: boolean;
    widget: DashboardWidget | null;
    filterField: string;
    onPeriod: (period: Period) => void;
  };
};

export function useDashboardReader({ embedded, request = {kind:'list'}, studio, previewDashboard }: ReaderOptions) {
  const isStudio=Boolean(studio);
  const { editing=false, previewing=false, widget=null, draft=null, filterField='' }=studio??{};
  const dark=useColorScheme()==='dark';
  const theme=useWorkspaceAppearance()?.theme;
  const locale=useLocale();
  const requestedId=request.kind==='dashboard'?request.id:undefined;
  const invalidLink=!isStudio&&!previewDashboard&&request.kind==='invalid';
  const [stored,setStored]=useState<StoredDashboard[]>([]);
  const [active,setActive]=useState('');
  const [loading,setLoading]=useState(!previewDashboard&&!invalidLink);
  const [loadError,setLoadError]=useState('');
  const [error,setError]=useState('');
  const [reload,setReload]=useState(0);
  const [catalogState,setCatalogState]=useState<{ catalog: DashboardCatalog; fallback?: boolean } | null>(null);
  const [sourceResults,setSourceResults]=useState<Partial<Record<Source,SourceResult>>>({});
  const [nativeResults,setNativeResults]=useState<Record<string,NativeResult>>({});
  const [exploration,setExploration]=useState<ExplorationState>({dashboardId:'',filters:[]});
  const [viewPeriod,setViewPeriod]=useState<ViewPeriod>();
  const [viewComparison,setViewComparison]=useState<{dashboardId:string;enabled:boolean}>();

  const canvasColor = dark ? '#1B222B' : '#F4F6F9';
  const bg = embedded ? `var(--omni-canvas, ${canvasColor})` : canvasColor;
  const surface=dark?'#222B36':'#FFFFFF';
  const fg=dark?'#EDF2F8':'#18283B';
  const muted=dark?'#ACB9CB':'#52647A';
  const border=dark?'#3A4758':'#DDE4ED';
  const selection=resolveDashboardSelection(stored.map(row=>row.dashboard.id),request,active);
  const selected=stored.find(d=>d.dashboard.id===selection)??null;
  const dashboard=previewDashboard??(isStudio?draft??selected?.dashboard??null:loading||loadError?null:selected?.dashboard??null);
  const accent=theme?.accent??DEFAULT_DASHBOARD_ACCENT;
  const accentInk=theme?.accent?workspaceAccentStyles(accent,surface).ink:dark?'#9ABAF9':accent;
  const basic={fontFamily:'inherit',color:fg};
  const btn = {
    ...basic, background: surface, border: '1px solid ' + border, borderRadius: ui.controlRadius,
    padding: ui.buttonPadding, minHeight: `var(--omni-control-height, ${ui.controlHeight}px)`, fontSize: 13, lineHeight: '18px',
    fontWeight: 550, cursor: 'pointer', boxSizing: 'border-box' as const, maxWidth: '100%',
  };
  const primary={...btn,background:accent,borderColor:accent,color:dashboardAccentText(accent)};
  const field = { ...btn, width: '100%', minWidth: 0, padding: ui.fieldPadding, fontWeight: 450, cursor: 'auto' };
  const card = { background: surface, border: '1px solid '+border, borderRadius: ui.panelRadius,
    padding: 16, minWidth: 0, boxSizing: 'border-box' as const };
  const linkedUnavailable=!isStudio&&!previewDashboard&&request.kind!=='list'&&!dashboard&&!loading&&!loadError;
  const rawCatalog = catalogState?.catalog ?? builtinDashboardCatalog;
  const catalog = useMemo(() => localizeDashboardCatalog(rawCatalog), [rawCatalog, locale]);
  const sessionFilters=!editing&&exploration.dashboardId===dashboard?.id?exploration.filters:NO_FILTERS;
  const temporaryPeriod=activeViewPeriod(dashboard,viewPeriod,editing);
  const queryPeriod:Period=temporaryPeriod?.period??dashboard?.period??DEFAULT_PERIOD;
  const comparisons=(!editing&&viewComparison?.dashboardId===dashboard?.id)?viewComparison?.enabled:undefined;
  const comparable=dashboard?.widgets.filter(item=>item.dateField
    &&['kpi','line','area','hour','bar','table','donut'].includes(item.kind)
    &&(item.periodOverride??queryPeriod).key!=='all')??[];
  const anyComparison=comparisons??comparable.some(item=>item.compare);
  const canvas=useMemo(()=>dashboard?layoutDashboard(dashboard):null,[dashboard]);
  const canvasWidgets=useMemo(()=>canvas?canvasOrder(canvas.widgets):[],[canvas]);
  const pairs=useMemo(()=>responsivePairs(canvasWidgets),[canvasWidgets]);
  const effectiveWidgets=useMemo(()=>(previewing?[]:widget?[widget]:canvasWidgets).map(item=>{
    const filtered=withExploration(item,sessionFilters);
    if(comparisons===undefined||!item.dateField||!isDataWidget(item.kind)||item.kind==='analysis'||item.kind==='answers')return filtered;
    return item.compare===comparisons?filtered:{...filtered,compare:comparisons};
  }),[previewing,widget,canvasWidgets,sessionFilters,comparisons]);
  const canExplore=Boolean(catalogState&&!catalogState.fallback&&!editing);
  const panelTheme={button:btn,field,muted};
  const chartActions=useMemo(()=>{
    const actions=new Map<Source,{filter:(filters:DashboardFilter[])=>void}>();
    if(canExplore&&dashboard)for(const source of new Set(dashboard.widgets.filter(item=>isDataWidget(item.kind)).map(item=>item.source))){
      actions.set(source,{filter:filters=>{applyExploration(source,filters);}});
    }
    return actions;
  },[canExplore,catalog,dashboard,sessionFilters]);
  const {nativePlans,issues,byId}=useMemo(()=>{
    const issues=new Map<string,string>();
    const byId=new Map(effectiveWidgets.map(item=>[item.id,item]));
    const plans=new Map<string,NativePlan>();
    const now=new Date();
    if(catalogState&&!catalogState.fallback)for(const item of effectiveWidgets){
      if(!isDataWidget(item.kind))continue;
      const source=catalog.get(item.source);
      const issue=widgetDataMessage(item,source);
      if(issue)issues.set(item.id,issue);
      if(!source||issue)continue;
      const plan=createNativePlan(source,item,queryPeriod,now);
      if(plan)plans.set(item.id, { ...plan, signature: JSON.stringify([locale, plan.signature]) });
    }
    return {nativePlans:plans,issues,byId};
  },[catalogState,catalog,effectiveWidgets,queryPeriod,locale]);
  const nativeSignature=useMemo(()=>JSON.stringify([...nativePlans].map(([id,plan])=>[id,plan.signature])),[nativePlans]);

  const queries=useMemo(()=>{
    const groups=new Map<Source,{definition:DashboardSource;keys:Set<string>;widgets:DashboardWidget[]}>();
    for(const item of effectiveWidgets){
      if(!catalogState || catalogState.fallback || !isDataWidget(item.kind)) continue;
      const plan=nativePlans.get(item.id),result=nativeResults[item.id];
      if(plan&&!(result?.signature===plan.signature&&result.fallback))continue;
      const definition=catalog.get(item.source);
      if(!definition || issues.has(item.id))continue;
      const group=groups.get(item.source)??{definition,keys:new Set<string>(),widgets:[] as DashboardWidget[]};
      for(const field of workspaceWidgetFields(item))group.keys.add(field);
      if(widget && definition.fields.has(filterField))group.keys.add(filterField);
      group.widgets.push(item);
      groups.set(item.source,group);
    }
    const now=new Date();
    return [...groups].map(([source,{definition,keys,widgets}])=>{
      const fields=[...keys].sort();
      // The inspector suggests values outside the active filter. Keep its full population.
      const filter=widget?'':workspaceDatasetFilter(definition,widgets,queryPeriod,now);
      return {source,definition,fields,filter,signature:JSON.stringify([locale,fields,filter])};
    });
  },[effectiveWidgets,catalogState,catalog,nativePlans,issues,nativeResults,widget,filterField,locale,queryPeriod]);

  useEffect(()=>{
    if(invalidLink)return;
    const controller=new AbortController();
    const {signal}=controller;
    setLoadError('');setError('');
    const definitions=previewDashboard ? Promise.resolve([]) : loadDashboards(
      new RestApiClient(),{includeLegacy: isStudio,dashboardId:requestedId,signal},
    );
    if(!previewDashboard){
      setLoading(true);
      void definitions.then(rows=>{
        if(signal.aborted)return;
        setStored(rows);
        setActive(current=>isStudio&&rows.some(row=>row.dashboard.id===current)?current:rows[0]?.dashboard.id??'');
      }).catch(()=>{
        if(signal.aborted)return;
        setStored([]);
        setLoadError(t('Could not load dashboards. Check your access to Support Dashboards and try again.'));
      }).finally(()=>{if(!signal.aborted)setLoading(false);});
    }
    // Start the first metadata page immediately. The viewer can stop once it has
    // resolved every source in the published definition, including denied ones.
    const sources=isStudio?undefined:definitions.then(rows=>{
      const published=previewDashboard??rows[0]?.dashboard;
      return new Set(published?.widgets.filter(w=>isDataWidget(w.kind)).map(w=>w.source));
    },()=>new Set<Source>());
    void loadDashboardCatalog(undefined,{sources,signal}).then(next=>{
      if(!signal.aborted)setCatalogState({catalog:next});
    }).catch(()=>{
      if(!signal.aborted)setCatalogState({catalog:builtinDashboardCatalog,fallback:true});
    });
    return ()=>controller.abort();
  },[reload,isStudio,previewDashboard,requestedId,invalidLink]);

  // A small bounded queue shares identical native requests within this batch.
  // Old responses cannot update the active dashboard after a query or catalog change.
  useEffect(()=>{
    if(!catalogState||catalogState.fallback)return;
    const controller=new AbortController();
    const signal={cancelled:false,signal:controller.signal};
    const api=limitDashboardReads(new RestApiClient());
    const cache=new Map<string,Promise<unknown>>();
    const pending=pendingDashboardPlans(nativePlans,nativeResults);
    async function worker(){
      while(!signal.cancelled&&pending.length){
        const next=pending.shift();if(!next)return;
        const {ids,plan}=next;
        let outcome:NativeResult;
        const {signature}=plan;
        try{
          const result=await plan.execute(api,signal,cache);
          outcome={signature,result};
        }catch(error){
          if(signal.cancelled)return;
          const failure=classifyNativeFailure(error);
          outcome=failure==='fallback'?{signature,fallback:true}:{signature,error:failure==='denied'
            ? t("You don't have permission to query this data.") : t('Try refreshing the data.')};
        }
        if(!signal.cancelled)setNativeResults(prev=>{
          const updated={...prev};
          for(const id of ids)updated[id]=outcome;
          return updated;
        });
      }
    }
    void Promise.all(Array.from({length:Math.min(3,pending.length)},()=>worker()));
    return()=>{signal.cancelled=true;controller.abort();};
  },[nativeSignature,catalogState]);


  // Falling back on one source should not restart another source's pagination.
  const inFlight=useRef(new Map<Source,{signature:string;cancel:()=>void}>());
  useEffect(()=>{
    const jobs=inFlight.current;
    return ()=>{ for(const job of jobs.values())job.cancel();jobs.clear(); };
  },[catalogState]);
  useEffect(()=>{
    const jobs=inFlight.current;
    for(const [source,job] of jobs){
      if(queries.some(q=>q.source===source&&q.signature===job.signature))continue;
      job.cancel();
      jobs.delete(source);
    }
    if (!catalogState || catalogState.fallback || !queries.length) return;
    const api=new RestApiClient();
    for(const {source,definition,fields,filter,signature} of queries){
      if (jobs.size>=3) break;
      if (jobs.has(source) || sourceResults[source]?.signature === signature) continue;
      const controller=new AbortController();
      const signal={cancelled:false,signal:controller.signal};
      const job={signature,cancel:()=>{signal.cancelled=true;controller.abort();}};
      jobs.set(source,job);
      function finish(result:SourceResult){
        if(signal.cancelled||jobs.get(source)!==job)return;
        jobs.delete(source);
        setSourceResults(prev=>({...prev,[source]:result}));
      }
      void fetchWorkspaceDataset(definition,fields,api,signal,filter).then(
        data=>finish({signature,data}),
        ()=>finish({signature,error:t('Could not query')+' '+definition.label+'. '+t('Try refreshing the data.')}),
      );
    }
  },[queries,catalogState,sourceResults]);

  function clearExploration(){setExploration({dashboardId:dashboard?.id??'',filters:[]});}
  function applyExploration(source:string,filters:DashboardFilter[]):boolean{
    if(!canExplore||!dashboard)return false;
    try{const next=mergeExplorationFilters(sessionFilters,source,filters,catalog,dashboard);setExploration({dashboardId:dashboard.id,filters:next});setError('');return true;}
    catch{setError(t('Could not apply the filter. Check the available fields and the limit of eight filters.'));return false;}
  }
  function changePeriod(period:Period){
    if(!dashboard)return;
    if(editing)studio?.onPeriod(period);else setViewPeriod({dashboardId:dashboard.id,period});
  }
  function resetData(){
    setSourceResults({});setNativeResults({});setCatalogState(null);setReload(n=>n+1);
  }
  function renderChart(original:DashboardWidget){
    const w=byId.get(original.id)??original;
    const query = queries.find(item => item.source === w.source);
    const result = sourceResults[w.source];
    const current = query && result?.signature === query.signature ? result : undefined;
    const message = catalogState?.fallback
      ? t('Could not check data permissions. Select Refresh data.')
      : issues.get(w.id);
    const plan=nativePlans.get(w.id),saved=nativeResults[w.id];
    const native=plan&&saved?.signature===plan.signature?saved:undefined;
    const useRecords=!plan||native?.fallback;
    return <DashboardVisualization widget={w} theme={theme} period={queryPeriod}
      native={native?.result} data={useRecords?current?.data:undefined} sourceError={message??native?.error??(useRecords?current?.error:undefined)} dark={dark}
      actions={chartActions.get(w.source)}/>;
  }

  // Plain text has no focusable mark or link to bring a scrollable tile into keyboard reach.
  function textScrollProps(w: DashboardWidget) {
    return w.kind === 'text' ? { role: 'group', tabIndex: 0, 'aria-label': w.title } : {};
  }
  function tileStyle(w:DashboardWidget){
    const appearance=normalizeAppearance(w.appearance);
    return {...card,background:appearance.background||surface,color:appearance.foreground||fg,borderColor:appearance.borderColor||border,
      ['--omni-foreground' as string]:appearance.foreground||fg,
      ['--omni-panel' as string]:appearance.background||surface,
      ['--omni-widget-rows' as string]:w.height,
      ['--omni-tile-padding' as string]:appearance.padding+'px',
      ['--omni-muted' as string]:appearance.foreground||muted,
      borderRadius:appearance.radius,padding:0,
      display:'flex',flexDirection:'column' as const,
      minWidth:0,position:'relative' as const,overflow:'hidden'};
  }
  function renderWidgetTitle(w:DashboardWidget){
    const appearance=normalizeAppearance(w.appearance);
    const title = appearance.showTitle ? w.title : '';
    const subtitle = appearance.visibility?.subtitle !== false ? appearance.subtitle : '';
    if (!title && !subtitle) return null;
    return <div className="omni-dashboard__tile-heading" style={{fontSize:`min(${appearance.titleSize+1}px, max(14px, 7cqi))`,flex:'0 0 auto',minWidth:0,
      overflowWrap:'anywhere',textAlign:appearance.alignment}}>
      {title}
      {subtitle&&<div style={{fontSize:12,fontWeight:400,marginTop:title?4:0,color:appearance.foreground||muted}}>{subtitle}</div>}
    </div>;
  }


  function renderContext(extra?:ReactNode){
    if(!dashboard)return null;
    return <div className="omni-dashboard__context" data-reset={temporaryPeriod?'true':'false'}>
        <label className="omni-dashboard__period"><DashboardIcon name="calendar"/>
          <select aria-label={t('Period')} value={queryPeriod.key} onChange={e=>changePeriod(periodFrom({key:e.target.value,start:queryPeriod.start,end:queryPeriod.end}))}>{PERIOD_KEYS.map(k=><option key={k} value={k}>{t(PERIOD_LABELS[k])}</option>)}</select>
          <DashboardIcon name="down"/>
        </label>
        {queryPeriod.key==='custom'&&<>
          <label className="omni-dashboard__date">{t('From')}<input type="date" style={field} value={queryPeriod.start??''} onChange={e=>changePeriod({key:'custom',start:e.target.value,end:queryPeriod.end})}/></label>
          <label className="omni-dashboard__date">{t('To')}<input type="date" style={field} min={queryPeriod.start} value={queryPeriod.end??''} onChange={e=>changePeriod({key:'custom',start:queryPeriod.start,end:e.target.value})}/></label>
        </>}
        {temporaryPeriod&&<button style={btn} onClick={()=>setViewPeriod(undefined)}>{t('Reset period')}</button>}
        {!editing&&comparable.length>0&&<button type="button" className="omni-dashboard__compare-toggle"
          style={btn} aria-pressed={anyComparison}
          onClick={()=>setViewComparison({dashboardId:dashboard.id,enabled:!anyComparison})}><DashboardIcon name="compare"/>{t('Compare')}</button>}
        {extra}
        {!editing&&<ExplorationBar key={dashboard.id} dashboard={dashboard} catalog={catalog} filters={sessionFilters} theme={panelTheme} disabled={!canExplore} onApply={applyExploration} onRemove={index=>setExploration({dashboardId:dashboard.id,filters:sessionFilters.filter((_,i)=>i!==index)})} onClear={clearExploration}>
          <button style={btn} onClick={resetData}><DashboardIcon name="refresh"/>{t('Refresh data')}</button>
        </ExplorationBar>}
    </div>;
  }
  const errors=<>
    {loadError&&<div role="alert" style={{...card,display:'flex',gap:12,alignItems:'center',flexWrap:'wrap',fontSize:13}}>{loadError}<button type="button" style={btn} onClick={resetData}>{t('Retry')}</button></div>}
    {error&&<div role="alert" style={{padding:12,borderRadius:8,border:'1px solid var(--omni-danger)',color:'var(--omni-danger)',fontSize:13}}>{error}</div>}
  </>;
  const pageStyle: React.CSSProperties = { ...basic, colorScheme:dark?'dark':'light',
    ['--omni-danger' as string]: dark ? '#FFA2A2' : '#AA2E40',
    ['--omni-rule' as string]: border, ['--omni-accent' as string]: accentInk, accentColor: theme?.accent,
    ['--omni-muted' as string]: muted, ['--omni-panel' as string]: surface,
    ['--omni-bg' as string]: bg, ['--omni-foreground' as string]: fg,
    background: bg, padding: embedded ? 0 : ui.pagePadding, minHeight: '100%', minWidth: 0,
    display: 'flex', flexDirection: 'column', gap: ui.gap,
  };
  return {
    canvasWidgets,pairs,selection,selected,stored,setStored,setActive,dashboard,loading,loadError,linkedUnavailable,
    errors,error,setError,resetData,catalogState,catalog,sourceResults,queryPeriod,clearExploration,
    setViewPeriod,setViewComparison,setExploration,renderChart,renderContext,renderWidgetTitle,
    tileStyle,textScrollProps,pageStyle,dark,theme,locale,basic,accent,accentInk,muted,border,btn,primary,field,card,
  };
}

type ViewerProps = { previewDashboard?: Dashboard; embedded?: boolean };

export function DashboardViewer({previewDashboard,embedded=false}:ViewerProps = {}){
  const location=useLocation();
  const request:DashboardRequest=previewDashboard?{kind:'list'}:readDashboardRequest(location?.search??'');
  const key=previewDashboard?'preview:'+previewDashboard.id:request.kind==='dashboard'?request.id:request.kind;
  return <WorkspaceAppearanceBoundary>
    <PublishedDashboard key={key} embedded={embedded} previewDashboard={previewDashboard} request={request}/>
  </WorkspaceAppearanceBoundary>;
}

function PublishedDashboard({embedded=false,previewDashboard,request}:ViewerProps & {request:DashboardRequest}){
  const {
    dashboard,canvasWidgets:widgets,pairs,errors,loading,loadError,linkedUnavailable,renderContext,renderChart,
    renderWidgetTitle,textScrollProps,tileStyle,card,pageStyle,muted,
  }=useDashboardReader({embedded,request,previewDashboard});
  return <div className="omni-dashboard" style={pageStyle}>
    <style>{dashboardStyles}</style>
    <header className="omni-dashboard__toolbar" data-editing="false" data-studio="false">
      <div className="omni-dashboard__title">
        <h1>{dashboard?.title||t('Dashboards')}</h1>
        {dashboard?.description&&<p style={{fontSize:13,color:muted,margin:'4px 0 0'}}>{dashboard.description}</p>}
      </div>
      {renderContext()}
    </header>
    {errors}
    {loading&&<p role="status" style={{fontSize:12,color:muted}}>{t('Loading dashboards…')}</p>}
    {linkedUnavailable&&<section style={card} role="status">
      <h2 style={{fontSize:17,marginTop:0}}>{t('Dashboard unavailable')}</h2>
      <p style={{fontSize:13,color:muted}}>{t('The link is invalid, the dashboard is archived, or you do not have access.')}</p>
    </section>}
    {!loading&&!loadError&&!dashboard&&!linkedUnavailable&&<section style={card}>
      <h2 style={{fontSize:17,marginTop:0}}>{t('No dashboards available')}</h2>
      <p style={{fontSize:13,color:muted}}>{t('Dashboards will appear here when you have access to them.')}</p>
    </section>}
    {dashboard&&<div className="omni-dashboard__canvas">
      <div className="omni-dashboard__grid" data-editing="false" data-dragging="false"
          style={{display:'grid',position:'relative',gridTemplateColumns:'repeat(var(--omni-dashboard-columns, 12), minmax(0, 1fr))',gridAutoRows:`var(--omni-dashboard-auto-rows, ${GRID_ROW_HEIGHT}px)`,gap:GRID_GAP,alignItems:'stretch'}}>
        {widgets.map((w,slot)=>{
          const title=renderWidgetTitle(w);
          return <section key={w.id} className="omni-dashboard__widget" data-pairing={pairs[slot]} data-kind={w.kind}
            data-short={w.height===2?'true':'false'} data-selected="false" data-gesture="false"
            style={{...tileStyle(w),
              gridColumn:'var(--omni-dashboard-column, '+(w.position!.x+1)+' / span '+w.width+')',
              gridRow:'var(--omni-dashboard-row, '+(w.position!.y+1)+' / span '+w.height+')',
              minHeight:'var(--omni-dashboard-min-height, 0px)',
            }}>
            <div className="omni-dashboard__tile-body" {...textScrollProps(w)}>
              {title&&<div className="omni-dashboard__widget-header">{title}</div>}
              <div className="omni-dashboard__widget-space omni-chart-slot">{renderChart(w)}</div>
            </div>
          </section>;
        })}
        {!widgets.length&&<div style={{...card,gridColumn:'1 / -1',gridRow:'span 3',padding:24,textAlign:'center'}}>
          <h2 style={{fontSize:17,margin:'0 0 8px'}}>{t('This dashboard has no content yet')}</h2>
        </div>}
      </div>
    </div>}
  </div>;
}
