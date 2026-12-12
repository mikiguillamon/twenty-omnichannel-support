import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { t, copyToClipboard } from 'twenty-sdk/front-component';
import { getDashboardPublication, publishDashboardLink, updateDashboardLink, unpublishDashboardLink } from '../lib/dashboard-navigation.ts';
import { DEFAULT_NAVIGATION_ICON } from '../lib/navigation-icons.ts';
import { NavigationIconPicker, NavigationIconPreview } from './navigation-icon-picker.tsx';
import { DashboardConfirmation } from './dashboard-confirmation.tsx';

type Publication=Awaited<ReturnType<typeof getDashboardPublication>>;
type Props={dashboard:{id:string;title:string};onClose:()=>void;styles:{card:CSSProperties;field:CSSProperties;btn:CSSProperties;primary:CSSProperties;muted:string;accent:string}};
function message(error:unknown):string{
  const code=error instanceof Error?error.message:'';
  if(code==='LAYOUTS_REQUIRED')return t('You need the Twenty Layouts (LAYOUTS) permission to modify the menu.');
  if(code==='ALREADY_PUBLISHED')return t('A shared shortcut to this dashboard already exists. Refresh the list.');
  if(code==='DASHBOARD_PAGE_UNAVAILABLE')return t('The dashboard viewing page was not found in this workspace.');
  if(code==='INVALID_NAME')return t('The name must be between 1 and 80 characters long.');
  return t('Could not confirm the operation. Refresh the status before trying again.');
}
export function DashboardPublishPanel({dashboard,onClose,styles}:Props){
  const {card,field,btn,primary,muted,accent}=styles;
  const [status,setStatus]=useState<Publication|null>(null);
  const [selected,setSelected]=useState('');
  const [name,setName]=useState(dashboard.title.slice(0,80));
  const [icon,setIcon]=useState<string>(DEFAULT_NAVIGATION_ICON);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [removalId,setRemovalId]=useState<string|null>(null);
  const removeButton=useRef<HTMLButtonElement>(null);
  const restoreRemoveFocus=useRef(false);
  const live=useRef(false);
  const request=useRef(0);
  const lock=useRef(false);
  function choose(next:Publication,id?:string){
    const row=next.managed.find(entry=>entry.id===id)??next.managed[0];
    setSelected(row?.id??'');setName((row?.name??dashboard.title).slice(0,80));setIcon(row?row.icon??'':DEFAULT_NAVIGATION_ICON);
  }
  async function load(id?:string){
    const seq=++request.current;
    setLoading(true);setError('');setStatus(null);
    try{
      const next=await getDashboardPublication(dashboard.id);
      if(!live.current||seq!==request.current)return;
      setStatus(next);choose(next,id);
    }catch(cause){if(live.current&&seq===request.current)setError(message(cause));}
    finally{if(live.current&&seq===request.current)setLoading(false);}
  }
  useEffect(()=>{live.current=true;void load();return()=>{live.current=false;request.current++;};},[dashboard.id]);
  useEffect(()=>{
    if(!removalId&&restoreRemoveFocus.current){
      restoreRemoveFocus.current=false;removeButton.current?.focus?.();
    }
  },[removalId]);
  const entry=status?.managed.find(item=>item.id===selected);
  const canWrite=Boolean(status?.canManage&&!loading&&!busy);
  async function save(){
    if(!status||!canWrite||lock.current||!name.trim()||(!entry&&status.otherCount))return;
    lock.current=true;setBusy(true);setError('');setNotice('');
    try{
      if(entry){
        await updateDashboardLink(entry.id,{name,...(icon&&icon!==entry.icon?{icon}:{})});
        if(live.current){setNotice(t('Shortcut updated.'));await load(entry.id);}
      }else{
        const result=await publishDashboardLink({name,link:status.link,icon});
        if(live.current){setNotice(t('Shared shortcut published. You may need to reload the Twenty menu.'));await load(result.id);}
      }
    }catch(cause){if(live.current){setError(message(cause));setStatus(null);}}
    finally{lock.current=false;if(live.current)setBusy(false);}
  }
  async function remove(){
    if(!entry||entry.id!==removalId||!canWrite||lock.current||!live.current)return;
    lock.current=true;setBusy(true);setNotice('');setError('');
    setRemovalId(null);
    try{
      const current=await getDashboardPublication(dashboard.id);
      if(!live.current)return;
      if(!current.canManage)throw Error('LAYOUTS_REQUIRED');
      if(!current.managed.some(row=>row.id===entry.id))throw Error('LINK_NOT_MANAGED');
      await unpublishDashboardLink(entry.id);
      if(live.current){setNotice(t('Shortcut removed.'));await load();}
    }catch(cause){if(live.current){setStatus(null);setError(message(cause));}}
    finally{lock.current=false;if(live.current)setBusy(false);}
  }
  if(removalId&&entry?.id===removalId)return <DashboardConfirmation title={t('Remove this shortcut?')}
    description={t('The link “')+entry.name+t('” will be removed from the shared menu. The dashboard and its data will be kept.')}
    confirmLabel="Retirar" styles={styles} onConfirm={()=>void remove()}
    onCancel={()=>{restoreRemoveFocus.current=true;setRemovalId(null);}}/>;
  return <section aria-label={t('Publish dashboard')} aria-busy={loading||busy} className="omni-dashboard__panel" style={card}>
    <div style={{display:'flex',gap:8,flexWrap:'wrap',justifyContent:'space-between',alignItems:'start'}}>
      <div><strong style={{fontSize:16}}>{t('Publish to the Twenty menu')}</strong><p style={{fontSize:12,color:muted,margin:'4px 0 0'}}>{t('Shared shortcut at the top level of the workspace · view only')}</p></div>
      <button type="button" style={btn} disabled={busy} onClick={onClose}>{t('Close')}</button>
    </div>
    {loading&&<p role="status" style={{fontSize:12,margin:0}}>{t('Checking page, permissions, and existing shortcuts…')}</p>}
    {error&&<p role="alert" style={{fontSize:12,margin:0}}>{error}</p>}
    {notice&&<p role="status" style={{fontSize:12,color:muted,margin:0}}>{notice}</p>}
    {status&&<>
      {!status.canManage&&<p role="alert" style={{fontSize:12,margin:0}}>{t('Your role lacks the Layouts (LAYOUTS) permission. You can copy the link. Publishing or editing shortcuts requires this permission.')}</p>}
      {status.otherCount>0&&<p role="status" style={{fontSize:12,margin:0}}>{t('There are') + ' '}{status.otherCount}{' ' + t('shared shortcuts created outside this manager. They will be left as they are, without creating duplicates.')}</p>}
      {status.managed.length>1&&<label style={{fontSize:12}}>{t('Managed shortcut')}<select style={field} disabled={busy} value={selected} onChange={event=>choose(status,event.target.value)}>{status.managed.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
      {(entry||!status.otherCount)&&<>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,230px),1fr))',gap:20,alignItems:'start'}}>
          <div style={{display:'grid',gap:10}}>
            <label style={{fontSize:12,display:'grid',gap:4}}>{t('Menu name')}<input style={field} value={name} disabled={!canWrite} maxLength={80} onChange={event=>setName(event.target.value)}/></label>
            <NavigationIconPicker value={icon} onChange={setIcon} disabled={!canWrite} field={field} btn={btn} accent={accent}/>
          </div>
          <div style={{display:'grid',gap:8,fontSize:12,color:muted}}>{t('Menu preview')}<div style={{display:'flex',alignItems:'center',gap:10,padding:12,border:'1px solid var(--omni-rule)',borderRadius:8,color:'inherit'}}><NavigationIconPreview value={icon}/><strong style={{overflowWrap:'anywhere'}}>{name||dashboard.title}</strong></div>
            <p style={{fontSize:12,lineHeight:1.55,margin:0}}>{t('The link respects existing permissions. Each user will see the data their Twenty role allows them to access.')}</p>
          </div>
        </div>
        <div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button type="button" style={primary} disabled={!canWrite||!name.trim()} onClick={()=>void save()}>{busy?t('Applying…'):entry?t('Save shortcut'):t('Publish shortcut')}</button>{entry&&<button ref={removeButton} type="button" style={btn} disabled={!canWrite}
          onClick={()=>{if(canWrite&&!lock.current)setRemovalId(entry.id);}}>{t('Remove shortcut')}</button>}</div>
      </>}
      <label style={{fontSize:12}}>{t('View link')}<input readOnly style={field} value={status.link}/></label>
      <div><button type="button" style={btn} disabled={busy} onClick={()=>void copyToClipboard(status.link).then(()=>setNotice(t('Link copied.'))).catch(()=>setError(t('Could not copy the link. Select the link field.')))}>{t('Copy link')}</button></div>
    </>}
    <div><button type="button" style={btn} disabled={loading||busy} onClick={()=>void load(selected)}>{t('Refresh status')}</button></div>
  </section>;
}
