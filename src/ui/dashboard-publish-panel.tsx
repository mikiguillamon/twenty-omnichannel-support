import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { copyToClipboard } from 'twenty-sdk/front-component';
import { getDashboardPublication, publishDashboardLink, updateDashboardLink, unpublishDashboardLink } from '../lib/dashboard-navigation.ts';
import { DEFAULT_NAVIGATION_ICON } from '../lib/navigation-icons.ts';
import { NavigationIconPicker, NavigationIconPreview } from './navigation-icon-picker.tsx';
import { DashboardConfirmation } from './dashboard-confirmation.tsx';

type Publication=Awaited<ReturnType<typeof getDashboardPublication>>;
type Props={dashboard:{id:string;title:string};onClose:()=>void;styles:{card:CSSProperties;field:CSSProperties;btn:CSSProperties;primary:CSSProperties;muted:string;accent:string}};
function message(error:unknown):string{
  const code=error instanceof Error?error.message:'';
  if(code==='LAYOUTS_REQUIRED')return 'Necesitas el permiso Diseños (LAYOUTS) de Twenty para modificar el menú.';
  if(code==='ALREADY_PUBLISHED')return 'Ya existe un acceso compartido a este dashboard. Actualiza la lista.';
  if(code==='DASHBOARD_PAGE_UNAVAILABLE')return 'No se encontró la página de consulta instalada en este workspace.';
  if(code==='INVALID_NAME')return 'El nombre debe tener entre 1 y 80 caracteres.';
  return 'No se pudo confirmar la operación. Actualiza el estado antes de reintentar.';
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
        if(live.current){setNotice('Acceso actualizado.');await load(entry.id);}
      }else{
        const result=await publishDashboardLink({name,link:status.link,icon});
        if(live.current){setNotice('Acceso compartido publicado. Puede ser necesario recargar el menú de Twenty.');await load(result.id);}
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
      if(live.current){setNotice('Acceso retirado.');await load();}
    }catch(cause){if(live.current){setStatus(null);setError(message(cause));}}
    finally{lock.current=false;if(live.current)setBusy(false);}
  }
  if(removalId&&entry?.id===removalId)return <DashboardConfirmation title="¿Retirar este acceso?"
    description={'El enlace «'+entry.name+'» se retirará del menú compartido. El dashboard y sus datos se conservarán.'}
    confirmLabel="Retirar" styles={styles} onConfirm={()=>void remove()}
    onCancel={()=>{restoreRemoveFocus.current=true;setRemovalId(null);}}/>;
  return <section aria-label="Publicar dashboard" aria-busy={loading||busy} style={{...card,display:'grid',gap:13}}>
    <div style={{display:'flex',gap:8,flexWrap:'wrap',justifyContent:'space-between',alignItems:'start'}}>
      <div><strong style={{fontSize:15}}>Publicar en el menú de Twenty</strong><p style={{fontSize:12,color:muted,margin:'4px 0 0'}}>Acceso compartido en la raíz del workspace · modo consulta</p></div>
      <button type="button" style={btn} disabled={busy} onClick={onClose}>Cerrar</button>
    </div>
    {loading&&<p role="status" style={{fontSize:12,margin:0}}>Comprobando página, permisos y accesos existentes…</p>}
    {error&&<p role="alert" style={{fontSize:12,margin:0}}>{error}</p>}
    {notice&&<p role="status" style={{fontSize:12,color:muted,margin:0}}>{notice}</p>}
    {status&&<>
      {!status.canManage&&<p role="alert" style={{fontSize:12,margin:0}}>Tu rol no tiene el permiso Diseños (LAYOUTS). Puedes copiar el enlace, pero no publicar ni editar accesos.</p>}
      {status.otherCount>0&&<p role="status" style={{fontSize:12,margin:0}}>Hay {status.otherCount} acceso(s) compartido(s) creados fuera de este gestor. No se modificarán ni se duplicarán.</p>}
      {status.managed.length>1&&<label style={{fontSize:12}}>Acceso gestionado<select style={field} disabled={busy} value={selected} onChange={event=>choose(status,event.target.value)}>{status.managed.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
      {(entry||!status.otherCount)&&<>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,230px),1fr))',gap:18,alignItems:'start'}}>
          <div style={{display:'grid',gap:10}}>
            <label style={{fontSize:12,display:'grid',gap:4}}>Nombre en el menú<input style={field} value={name} disabled={!canWrite} maxLength={80} onChange={event=>setName(event.target.value)}/></label>
            <NavigationIconPicker value={icon} onChange={setIcon} disabled={!canWrite} field={field} btn={btn} accent={accent}/>
          </div>
          <div style={{display:'grid',gap:8,fontSize:12,color:muted}}>Vista previa del menú
            <div style={{display:'flex',alignItems:'center',gap:10,padding:12,border:'1px solid currentColor',borderRadius:7,color:'inherit'}}><NavigationIconPreview value={icon}/><strong style={{overflowWrap:'anywhere'}}>{name||dashboard.title}</strong></div>
            <p style={{fontSize:12,lineHeight:1.55,margin:0}}>El enlace no concede permisos adicionales. Cada usuario verá los datos autorizados por su rol de Twenty.</p>
          </div>
        </div>
        <div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button type="button" style={primary} disabled={!canWrite||!name.trim()} onClick={()=>void save()}>{busy?'Aplicando…':entry?'Guardar acceso':'Publicar acceso'}</button>{entry&&<button ref={removeButton} type="button" style={btn} disabled={!canWrite}
          onClick={()=>{if(canWrite&&!lock.current)setRemovalId(entry.id);}}>Retirar acceso</button>}</div>
      </>}
      <label style={{fontSize:12}}>Enlace de consulta<input readOnly style={field} value={status.link}/></label>
      <div><button type="button" style={btn} disabled={busy} onClick={()=>void copyToClipboard(status.link).then(()=>setNotice('Enlace copiado.')).catch(()=>setError('No se pudo copiar. Selecciona el campo del enlace.'))}>Copiar enlace</button></div>
    </>}
    <div><button type="button" style={btn} disabled={loading||busy} onClick={()=>void load(selected)}>Actualizar estado</button></div>
  </section>;
}
