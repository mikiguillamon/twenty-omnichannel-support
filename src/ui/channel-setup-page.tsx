import { useEffect, useRef, useState } from 'react';
import { useColorScheme } from 'twenty-sdk/front-component';
import { IDS } from '../constants/ids.ts';
import { addChannel, destroyDisabledChannel, getChannels, isValidCode, normalizeCode, updateChannelStatus, filterChannels, channelStatusCounts, isChannelActivationConfirmed } from '../lib/support-channels.ts';
import type { ChannelStatus, ChannelType, SupportChannel } from '../lib/support-channels.ts';

export function ChannelSetup() {
  const dark=useColorScheme()==='dark';
  const [rows,setRows]=useState<SupportChannel[]>([]);
  const [loading,setLoading]=useState(true);
  const [readError,setReadError]=useState(false);
  const [revision,setRevision]=useState(0);
  const [name,setName]=useState('');
  const [code,setCode]=useState('');
  const [kind,setKind]=useState<ChannelType>('EMAIL');
  const [provider,setProvider]=useState('');
  const [identifier,setIdentifier]=useState('');
  const [busy,setBusy]=useState(false);
  const [verifiedId,setVerifiedId]=useState<string|null>(null);
  const [createOpen,setCreateOpen]=useState(false);
  const [query,setQuery]=useState('');
  const [statusFilter,setStatusFilter]=useState('all');
  const [typeFilter,setTypeFilter]=useState('all');
  const lock=useRef(false);
  const [feedback,setFeedback]=useState('');
  const [error,setError]=useState('');
  const [removingId,setRemovingId]=useState<string|null>(null);
  const [removalCode,setRemovalCode]=useState('');
  const [externalStopped,setExternalStopped]=useState(false);
  useEffect(()=>{
    let live=true;setLoading(true);setReadError(false);setVerifiedId(null);
    getChannels().then(data=>{if(live)setRows(data.sort((a,b)=>(a.name||'').localeCompare(b.name||'')));})
      .catch(()=>{if(live)setReadError(true);}).finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;};
  },[revision]);
  const border=dark?'#455164':'#E1E6ED';
  const muted=dark?'#AAB6C6':'#657385';
  const surface=dark?'#252D38':'#FFFFFF';
  const canvas=dark?'#1D232C':'#F8FAFC';
  const fg=dark?'#F4F6FA':'#20252D';
  const field={padding:'9px 10px',border:'1px solid '+border,borderRadius:7,width:'100%',boxSizing:'border-box' as const,
    background:surface,color:fg,fontSize:13,fontFamily:'inherit'};
  const button={padding:'8px 12px',border:'1px solid '+border,borderRadius:7,cursor:'pointer',background:surface,color:fg,fontSize:13,fontFamily:'inherit'};
  async function create() {
    if(lock.current||loading||readError)return;
    setError('');setFeedback('');
    const key=code.trim().toLowerCase();
    if(!name.trim())return setError('Indica un nombre para el canal.');
    if(!isValidCode(key))return setError('El código debe tener 3-64 caracteres: minúsculas, números y guiones.');
    if(rows.some(r=>r.code?.toLowerCase()===key))return setError('Ya existe un canal con ese código.');
    lock.current=true;setBusy(true);
    try {
      await addChannel({name:name.trim(),code:key,channelType:kind,provider:provider.trim(),externalIdentifier:identifier.trim()});
      setName('');setCode('');setProvider('');setIdentifier('');setCreateOpen(false);
      setFeedback('Canal creado desactivado. Comprueba la integración antes de marcarlo activo.');
      setRevision(n=>n+1);
    }catch{setError('No se pudo crear el canal. Comprueba tus permisos y el API Playground.');}
    finally{lock.current=false;setBusy(false);}
  }
  async function changeStatus(row:SupportChannel,status:ChannelStatus) {
    if(lock.current||loading||readError||(status==='ACTIVE'&&!isChannelActivationConfirmed(verifiedId,row.id)))return;
    lock.current=true;setError('');setFeedback('');setBusy(true);
    try {
      await updateChannelStatus(row.id,status);
      setRows(current=>current.map(item=>item.id===row.id?{...item,status}:item));
      setVerifiedId(null);
      setRemovingId(null);setRemovalCode('');setExternalStopped(false);
      setFeedback('Estado actualizado en Twenty. Los workflows externos no se activan ni detienen automáticamente.');
    }catch{setError('No se pudo actualizar el estado del canal. Comprueba los permisos.');}
    finally{lock.current=false;setBusy(false);}
  }

  function closeRemoval() {
    setRemovingId(null);setRemovalCode('');setExternalStopped(false);
  }
  async function remove(row:SupportChannel) {
    if (lock.current || busy || loading || readError || removingId!==row.id || row.status!=='DISABLED' ||
        removalCode!==(row.code||row.id) || !externalStopped) return;
    lock.current=true;setBusy(true);setError('');setFeedback('');
    try {
      await destroyDisabledChannel(row.id,row.code??null);
      closeRemoval();
      setFeedback('Canal eliminado. Las consultas, mensajes e identidades permanecen en Twenty, desvinculados de este canal.');
    } catch (reason) {
      const code=reason instanceof Error?reason.message:'';
      const status=reason && typeof reason==='object' && 'status' in reason
        ? (reason as {status?:unknown}).status : null;
      setError(code==='CHANNEL_NOT_DISABLED'
        ? 'El canal ya no está desactivado. Actualiza la lista y vuelve a intentarlo.'
        : code==='CHANNEL_CHANGED'
          ? 'El canal ha cambiado. Actualiza la lista y vuelve a confirmar.'
          : code==='CHANNEL_READ_FAILED'
            ? 'Twenty ha devuelto una respuesta inesperada al comprobar el canal. No se ha enviado ninguna petición de borrado.'
            : status===403
              ? 'Twenty rechaza la eliminación (HTTP 403). El usuario y el rol de Omnichannel Support deben tener permiso Destroy sobre Canales.'
              : status===401
                ? 'Twenty rechaza la sesión (HTTP 401). Vuelve a entrar y comprueba los permisos.'
                : status===404
                  ? 'Twenty no encuentra el canal (HTTP 404). Actualiza la lista antes de intentarlo otra vez.'
                  : 'No se pudo eliminar el canal'+(typeof status==='number'?' (HTTP '+status+')':'')+'. Detalle: '+(code||'error desconocido'));
    } finally {
      lock.current=false;setBusy(false);setRevision(n=>n+1);
    }
  }
  const counts=channelStatusCounts(rows);
  const visible=filterChannels(rows,{query,status:statusFilter,type:typeFilter});
  const statusLabels={ACTIVE:'Activo',PAUSED:'En pausa',DISABLED:'Desactivado'};
  const healthLabels:Record<string,string>={UNKNOWN:'Sin información',HEALTHY:'Correcto',WARNING:'Advertencia',CRITICAL:'Crítico'};
  const primary={...button,background:'#4354CB',borderColor:'#4354CB',color:'#fff'};
  return <div style={{padding:'20px 22px 24px',background:canvas,color:fg,fontFamily:'inherit',minHeight:'100%',display:'flex',flexDirection:'column',gap:18}}>
    <header style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:12,flexWrap:'wrap'}}><div><h1 style={{fontSize:22,fontWeight:650,margin:0,letterSpacing:'-0.02em'}}>Canales</h1><p style={{fontSize:13,color:muted}}>Gestiona los buzones y números de este workspace.</p></div><button type="button" style={primary} aria-expanded={createOpen} disabled={busy||loading||readError} onClick={()=>setCreateOpen(v=>!v)}>{createOpen?'Cerrar formulario':'+ Nuevo canal'}</button></header>
    {error&&<p role="alert" style={{color:dark?'#FCA5A5':'#B91C1C',margin:0}}>{error}</p>}
    {feedback&&<p role="status" style={{color:dark?'#86EFAC':'#166534',margin:0}}>{feedback}</p>}
    {!loading&&!readError&&<div role="status" style={{display:'flex',gap:12,flexWrap:'wrap',fontSize:13,color:muted}}><strong>{counts.total} canales cargados</strong><span>{counts.active} activos</span><span>{counts.paused} en pausa</span><span>{counts.disabled} desactivados</span>{counts.unknown>0&&<span>{counts.unknown} sin estado</span>}</div>}
    {createOpen&&<section style={{background:surface,border:'1px solid '+border,borderRadius:10,padding:16,display:'flex',flexDirection:'column',gap:12}}>
      <strong>Añadir canal</strong>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(195px, 1fr))',gap:12}}>
        <label>Nombre<input style={field} value={name} placeholder="Email - Información" onChange={e=>{
          const next=e.target.value;if(!code||code===normalizeCode(name))setCode(normalizeCode(next));setName(next);
        }}/></label>
        <label>Código único<input style={field} value={code} placeholder="email-informacion" onChange={e=>setCode(e.target.value.toLowerCase())}/></label>
        <label>Tipo<select style={field} value={kind} onChange={e=>setKind(e.target.value as ChannelType)}>
          <option value="EMAIL">Email</option><option value="WHATSAPP">WhatsApp</option>
          <option value="INSTAGRAM">Instagram</option>
          <option value="TELEGRAM">Telegram</option>
          <option value="PHONE">Llamadas telefónicas</option>
        </select></label>
        <label>Proveedor<input style={field} value={provider} placeholder="Gmail, Microsoft 365, Evolution API" onChange={e=>setProvider(e.target.value)}/></label>
        <label>Identificador externo<input style={field} value={identifier} placeholder="Buzón o ID de instancia" onChange={e=>setIdentifier(e.target.value)}/></label>
      </div>
      <p style={{color:muted,fontSize:12}}>No introduzcas contraseñas ni claves API. El canal se creará en estado Desactivado.</p>
      <div><button type="button" style={button} disabled={busy||loading||readError} onClick={()=>void create()}>
        {busy?'Guardando…':'Crear canal desactivado'}</button></div>
    </section>}
    <section style={{display:'flex',flexDirection:'column',gap:10}}>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
        <strong>Canales de este workspace</strong>
        <button type="button" style={button} disabled={busy} onClick={()=>setRevision(n=>n+1)}>Actualizar</button>
      </div>
      {!loading&&!readError&&rows.length>0&&<div style={{display:'flex',gap:8,flexWrap:'wrap'}}><input aria-label="Buscar canales" placeholder="Nombre, código o proveedor" value={query} disabled={busy} onChange={e=>{setQuery(e.target.value);setVerifiedId(null);closeRemoval();}} style={{...field,flex:'2 1 200px',width:'auto'}}/><select aria-label="Estado del canal" value={statusFilter} disabled={busy} onChange={e=>{setStatusFilter(e.target.value);setVerifiedId(null);closeRemoval();}} style={{...field,flex:'1 1 130px',width:'auto'}}><option value="all">Todos los estados</option>{Object.entries(statusLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select><select aria-label="Tipo de canal" value={typeFilter} disabled={busy} onChange={e=>{setTypeFilter(e.target.value);setVerifiedId(null);closeRemoval();}} style={{...field,flex:'1 1 130px',width:'auto'}}><option value="all">Todos los tipos</option>{['EMAIL','WHATSAPP','INSTAGRAM','TELEGRAM','PHONE'].map(type=><option key={type} value={type}>{type}</option>)}</select></div>}
      {loading&&<p role="status">Cargando canales…</p>}
      {readError&&<p role="alert">No se pudieron leer los canales. Comprueba el permiso de lectura y la API REST.</p>}
      {!loading&&!readError&&rows.length===0&&<p style={{color:muted}}>Todavía no hay canales. Pulsa Nuevo canal para crear el primero.</p>}
      {!loading&&!readError&&rows.length>0&&!visible.length&&<p role="status">Ningún canal coincide con los filtros.</p>}
      {!loading&&!readError&&visible.map(row=><article key={row.id} style={{background:surface,border:'1px solid '+border,padding:16,borderRadius:10,display:'flex',flexDirection:'column',gap:10}}>
        <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}>
          <div><strong>{row.name||row.code||'Sin nombre'}</strong>
            <p style={{fontSize:12,color:muted,margin:'5px 0'}}>
              {row.channelType==='WHATSAPP'?'WhatsApp':row.channelType==='INSTAGRAM'?'Instagram':row.channelType==='TELEGRAM'?'Telegram':row.channelType==='PHONE'?'Llamadas':'Email'} · {row.code||'Sin código'} · {row.provider||'Proveedor no definido'}
            </p></div>
          <div style={{fontSize:12}}>{row.status?statusLabels[row.status]:'Sin estado'} · Salud: {healthLabels[row.health||'UNKNOWN']||'Sin información'}</div>
        </div>
        {row.status!=='ACTIVE'&&<label style={{display:'flex',gap:8,alignItems:'flex-start',fontSize:12,color:muted}}><input type="checkbox" checked={isChannelActivationConfirmed(verifiedId,row.id)} disabled={busy} onChange={e=>setVerifiedId(e.target.checked?row.id:null)}/>He comprobado la integración de este canal concreto.</label>}
        <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
          {row.status!=='ACTIVE'&&<button type="button" style={button} disabled={busy||!isChannelActivationConfirmed(verifiedId,row.id)} onClick={()=>void changeStatus(row,'ACTIVE')}>Marcar activo</button>}
          {row.status==='ACTIVE'&&<button type="button" style={button} disabled={busy} onClick={()=>void changeStatus(row,'PAUSED')}>Pausar</button>}
          {row.status!=='DISABLED'&&<button type="button" style={button} disabled={busy} onClick={()=>void changeStatus(row,'DISABLED')}>Desactivar</button>}
          {row.status==='DISABLED'&&<button type="button" style={{...button,color:dark?'#FCA5A5':'#B91C1C'}} disabled={busy}
            onClick={()=>{setRemovingId(row.id);setRemovalCode('');setExternalStopped(false);setError('');setFeedback('');}}>
            Eliminar canal
          </button>}
        </div>
        {removingId===row.id&&<section aria-label="Confirmar eliminación de canal" style={{padding:12,border:'1px solid '+(dark?'#F87171':'#DC2626'),borderRadius:8,display:'flex',flexDirection:'column',gap:10}}>
          <strong>Eliminar definitivamente «{row.name||row.code||'este canal'}»</strong>
          <p style={{fontSize:13,margin:0}}>Solo se eliminará este canal. Las consultas, mensajes e identidades se conservarán en Twenty, pero dejarán de estar vinculados a él. Esta acción no se puede deshacer.</p>
          <p style={{fontSize:12,color:muted,margin:0}}>Detén los triggers y ejecuciones pendientes de n8n que utilizan este canal y guarda una copia de los datos necesarios. Desactivar aquí no detiene n8n automáticamente.</p>
          <label style={{display:'flex',gap:9,fontSize:13,alignItems:'flex-start'}}>
            <input type="checkbox" checked={externalStopped} disabled={busy} onChange={e=>setExternalStopped(e.target.checked)}/>
            Confirmo que he detenido las automatizaciones externas de este canal.
          </label>
          <label style={{fontSize:13}}>Escribe <code>{row.code||row.id}</code> para confirmar
            <input style={field} autoComplete="off" value={removalCode} disabled={busy} onChange={e=>setRemovalCode(e.target.value)} placeholder={row.code||row.id}/>
          </label>
          <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
            <button type="button" disabled={busy||!externalStopped||removalCode!==(row.code||row.id)}
              style={{...button,color:'#FFFFFF',background:'#B91C1C',borderColor:'#B91C1C'}} onClick={()=>void remove(row)}>
              {busy?'Eliminando…':'Eliminar definitivamente'}
            </button>
            <button type="button" style={button} disabled={busy} onClick={closeRemoval}>Cancelar</button>
          </div>
        </section>}
      </article>)}
      {!readError&&!loading&&<p style={{fontSize:12,color:muted}}>El estado en Twenty no enciende ni detiene n8n. La salud refleja la información registrada por la integración, no una prueba en tiempo real.</p>}
      {rows.length>=100&&<p style={{fontSize:12,color:muted}}>Se muestran hasta 100 canales. Utiliza la tabla de abajo para acceder al resto.</p>}
    </section>
    <details style={{background:surface,padding:16,border:'1px solid '+border,borderRadius:10}}>
      <summary style={{cursor:'pointer',fontWeight:600}}>Cómo conectar cada canal</summary>
      <ol style={{paddingLeft:22,display:'flex',flexDirection:'column',gap:6,fontSize:13}}>
        <li>Crea solo los buzones o números que utiliza este cliente. El estado inicial es Desactivado.</li>
        <li>Configura Gmail, Microsoft 365 o Evolution API por separado en n8n.</li>
        <li>Comprueba la configuración del Canal y el estado ACTIVE antes de enviar eventos desde n8n.</li>
        <li>Envía los eventos normalizados al endpoint autenticado de Omnichannel con un único HTTP Request desde n8n.</li>
        <li>Define las reglas desde la pestaña Gestión de consultas. Tras probar el flujo, confirma la integración y marca el canal activo.</li>
      </ol>
      <p style={{fontSize:12,color:muted}}>El estado aquí es informativo hasta que el flujo externo respete esa comprobación. No introduzcas credenciales en estos registros.</p>
    </details>
  </div>;
}
