import { useWorkspaceAppearance, WorkspaceAppearanceBoundary } from './workspace-appearance-context.tsx';
import { workspacePrimary } from '../lib/workspace-appearance.ts';
import { useEffect, useRef, useState } from 'react';
import { t, useColorScheme } from 'twenty-sdk/front-component';
import { IDS } from '../constants/ids.ts';
import { addChannel, destroyDisabledChannel, getChannels, isValidCode, normalizeCode, updateChannelStatus, filterChannels, channelStatusCounts, isChannelActivationConfirmed } from '../lib/support-channels.ts';
import type { ChannelStatus, ChannelType, SupportChannel } from '../lib/support-channels.ts';

export function ChannelSetup() {
  return <WorkspaceAppearanceBoundary><ChannelSetupContent /></WorkspaceAppearanceBoundary>;
}

function ChannelSetupContent() {
  const theme=useWorkspaceAppearance()?.theme;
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
    if(!name.trim())return setError(t('Enter a channel name.'));
    if(!isValidCode(key))return setError(t('The code must be 3–64 characters and contain only lowercase letters, numbers, and hyphens.'));
    if(rows.some(r=>r.code?.toLowerCase()===key))return setError(t('A channel with that code already exists.'));
    lock.current=true;setBusy(true);
    try {
      await addChannel({name:name.trim(),code:key,channelType:kind,provider:provider.trim(),externalIdentifier:identifier.trim()});
      setName('');setCode('');setProvider('');setIdentifier('');setCreateOpen(false);
      setFeedback(t('The channel was created as inactive. Verify the integration before marking it active.'));
      setRevision(n=>n+1);
    }catch{setError(t('Could not create the channel. Check your permissions and the API Playground.'));}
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
      setFeedback(t('Status updated in Twenty. External workflows are managed separately.'));
    }catch{setError(t('Could not update the channel status. Check your permissions.'));}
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
      setFeedback(t('Channel deleted. Its conversations, messages, and identities remain in Twenty and have been unlinked from the channel.'));
    } catch (reason) {
      const code=reason instanceof Error?reason.message:'';
      const status=reason && typeof reason==='object' && 'status' in reason
        ? (reason as {status?:unknown}).status : null;
      setError(code==='CHANNEL_NOT_DISABLED'
        ? t('The channel is no longer inactive. Refresh the list and try again.')
        : code==='CHANNEL_CHANGED'
          ? t('The channel has changed. Refresh the list and confirm again.')
          : code==='CHANNEL_READ_FAILED'
            ? t('Twenty returned an unexpected response while checking the channel. No deletion request was sent.')
            : status===403
              ? t('Twenty denied the deletion (HTTP 403). The user and the Omnichannel Support role must have the Destroy permission on Channels.')
              : status===401
                ? t('Twenty rejected the session (HTTP 401). Sign in again and check your permissions.')
                : status===404
                  ? t('Twenty cannot find the channel (HTTP 404). Refresh the list before trying again.')
                  : t('Could not delete the channel')+(typeof status==='number'?' (HTTP '+status+')':'')+(t('. Details:') + ' ')+(code||t('unknown error')));
    } finally {
      lock.current=false;setBusy(false);setRevision(n=>n+1);
    }
  }
  const counts=channelStatusCounts(rows);
  const visible=filterChannels(rows,{query,status:statusFilter,type:typeFilter});
  const statusLabels={ACTIVE:t('Active'),PAUSED:t('Paused'),DISABLED:t('Disabled')};
  const healthLabels:Record<string,string>={UNKNOWN:t('No information'),HEALTHY:t('Healthy'),WARNING:t('Warning'),CRITICAL:t('Critical')};
  const primary={...button,...workspacePrimary(theme,'#4354CB')};
  return <div style={{padding:'20px 22px 24px',background:canvas,color:fg,fontFamily:'inherit',minHeight:'100%',display:'flex',flexDirection:'column',gap:18}}>
    <header style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:12,flexWrap:'wrap'}}><div><h1 style={{fontSize:22,fontWeight:650,margin:0,letterSpacing:'-0.02em'}}>{t('Channels')}</h1><p style={{fontSize:13,color:muted}}>{t('Manage mailboxes and numbers in this workspace.')}</p></div><button type="button" style={primary} aria-expanded={createOpen} disabled={busy||loading||readError} onClick={()=>setCreateOpen(v=>!v)}>{createOpen?t('Close form'):t('+ New channel')}</button></header>
    {error&&<p role="alert" style={{color:dark?'#FCA5A5':'#B91C1C',margin:0}}>{error}</p>}
    {feedback&&<p role="status" style={{color:dark?'#86EFAC':'#166534',margin:0}}>{feedback}</p>}
    {!loading&&!readError&&<div role="status" style={{display:'flex',gap:12,flexWrap:'wrap',fontSize:13,color:muted}}><strong>{counts.total}{' ' + t('channels loaded')}</strong><span>{counts.active}{' ' + t('active')}</span><span>{counts.paused}{' ' + t('paused')}</span><span>{counts.disabled}{' ' + t('inactive')}</span>{counts.unknown>0&&<span>{counts.unknown}{' ' + t('no status')}</span>}</div>}
    {createOpen&&<section style={{background:surface,border:'1px solid '+border,borderRadius:10,padding:16,display:'flex',flexDirection:'column',gap:12}}>
      <strong>{t('Add channel')}</strong>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(195px, 1fr))',gap:12}}>
        <label>{t('Name')}<input style={field} value={name} placeholder={t('Email - Information')} onChange={e=>{
          const next=e.target.value;if(!code||code===normalizeCode(name))setCode(normalizeCode(next));setName(next);
        }}/></label>
        <label>{t('Unique code')}<input style={field} value={code} placeholder="email-informacion" onChange={e=>setCode(e.target.value.toLowerCase())}/></label>
        <label>{t('Type')}<select style={field} value={kind} onChange={e=>setKind(e.target.value as ChannelType)}>
          <option value="EMAIL">{t('Email')}</option><option value="WHATSAPP">{t('WhatsApp')}</option>
          <option value="INSTAGRAM">{t('Instagram')}</option>
          <option value="TELEGRAM">{t('Telegram')}</option>
          <option value="PHONE">{t('Phone calls')}</option>
        </select></label>
        <label>{t('Provider')}<input style={field} value={provider} placeholder="Gmail, Microsoft 365, Evolution API" onChange={e=>setProvider(e.target.value)}/></label>
        <label>{t('External ID')}<input style={field} value={identifier} placeholder={t('Mailbox or instance ID')} onChange={e=>setIdentifier(e.target.value)}/></label>
      </div>
      <p style={{color:muted,fontSize:12}}>{t('Keep passwords and API keys out of this form. The channel will be created as Inactive.')}</p>
      <div><button type="button" style={button} disabled={busy||loading||readError} onClick={()=>void create()}>
        {busy?t('Saving…'):t('Create inactive channel')}</button></div>
    </section>}
    <section style={{display:'flex',flexDirection:'column',gap:10}}>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
        <strong>{t('Channels in this workspace')}</strong>
        <button type="button" style={button} disabled={busy} onClick={()=>setRevision(n=>n+1)}>{t('Refresh')}</button>
      </div>
      {!loading&&!readError&&rows.length>0&&<div style={{display:'flex',gap:8,flexWrap:'wrap'}}><input aria-label={t('Search channels')} placeholder={t('Name, code, or provider')} value={query} disabled={busy} onChange={e=>{setQuery(e.target.value);setVerifiedId(null);closeRemoval();}} style={{...field,flex:'2 1 200px',width:'auto'}}/><select aria-label={t('Channel status')} value={statusFilter} disabled={busy} onChange={e=>{setStatusFilter(e.target.value);setVerifiedId(null);closeRemoval();}} style={{...field,flex:'1 1 130px',width:'auto'}}><option value="all">{t('All statuses')}</option>{Object.entries(statusLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select><select aria-label={t('Channel type')} value={typeFilter} disabled={busy} onChange={e=>{setTypeFilter(e.target.value);setVerifiedId(null);closeRemoval();}} style={{...field,flex:'1 1 130px',width:'auto'}}><option value="all">{t('All types')}</option>{['EMAIL','WHATSAPP','INSTAGRAM','TELEGRAM','PHONE'].map(type=><option key={type} value={type}>{type}</option>)}</select></div>}
      {loading&&<p role="status">{t('Loading channels…')}</p>}
      {readError&&<p role="alert">{t('Could not read the channels. Check the read permission and the REST API.')}</p>}
      {!loading&&!readError&&rows.length===0&&<p style={{color:muted}}>{t('There are no channels yet. Select New channel to create one.')}</p>}
      {!loading&&!readError&&rows.length>0&&!visible.length&&<p role="status">{t('No channels match the filters.')}</p>}
      {!loading&&!readError&&visible.map(row=><article key={row.id} style={{background:surface,border:'1px solid '+border,padding:16,borderRadius:10,display:'flex',flexDirection:'column',gap:10}}>
        <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}>
          <div><strong>{row.name||row.code||t('Unnamed')}</strong>
            <p style={{fontSize:12,color:muted,margin:'5px 0'}}>
              {row.channelType==='WHATSAPP'?t('WhatsApp'):row.channelType==='INSTAGRAM'?t('Instagram'):row.channelType==='TELEGRAM'?t('Telegram'):row.channelType==='PHONE'?t('Calls'):t('Email')} · {row.code||t('No code')} · {row.provider||t('Provider not set')}
            </p></div>
          <div style={{fontSize:12}}>{row.status?statusLabels[row.status]:t('No status')}{' ' + t('· Health:') + ' '}{healthLabels[row.health||'UNKNOWN']||t('No information')}</div>
        </div>
        {row.status!=='ACTIVE'&&<label style={{display:'flex',gap:8,alignItems:'flex-start',fontSize:12,color:muted}}><input type="checkbox" checked={isChannelActivationConfirmed(verifiedId,row.id)} disabled={busy} onChange={e=>setVerifiedId(e.target.checked?row.id:null)}/>{t('I’ve verified the integration for this channel.')}</label>}
        <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
          {row.status!=='ACTIVE'&&<button type="button" style={button} disabled={busy||!isChannelActivationConfirmed(verifiedId,row.id)} onClick={()=>void changeStatus(row,'ACTIVE')}>{t('Mark active')}</button>}
          {row.status==='ACTIVE'&&<button type="button" style={button} disabled={busy} onClick={()=>void changeStatus(row,'PAUSED')}>{t('Pause')}</button>}
          {row.status!=='DISABLED'&&<button type="button" style={button} disabled={busy} onClick={()=>void changeStatus(row,'DISABLED')}>{t('Deactivate')}</button>}
          {row.status==='DISABLED'&&<button type="button" style={{...button,color:dark?'#FCA5A5':'#B91C1C'}} disabled={busy}
            onClick={()=>{setRemovingId(row.id);setRemovalCode('');setExternalStopped(false);setError('');setFeedback('');}}>{t('Delete channel')}</button>}
        </div>
        {removingId===row.id&&<section aria-label={t('Confirm channel deletion')} style={{padding:12,border:'1px solid '+(dark?'#F87171':'#DC2626'),borderRadius:8,display:'flex',flexDirection:'column',gap:10}}>
          <strong>{t('Permanently delete «')}{row.name||row.code||t('this channel')}»</strong>
          <p style={{fontSize:13,margin:0}}>{t('Only this channel will be deleted. Its conversations, messages, and identities will remain in Twenty and be unlinked from the channel. Deletion is permanent.')}</p>
          <p style={{fontSize:12,color:muted,margin:0}}>{t('Stop the n8n triggers and pending executions that use this channel and save a copy of the data you need. Stop n8n separately.')}</p>
          <label style={{display:'flex',gap:9,fontSize:13,alignItems:'flex-start'}}>
            <input type="checkbox" checked={externalStopped} disabled={busy} onChange={e=>setExternalStopped(e.target.checked)}/>{t('I confirm that I’ve stopped external automations for this channel.')}</label>
          <label style={{fontSize:13}}>{t('Type') + ' '}<code>{row.code||row.id}</code> {' ' + t('to confirm')}<input style={field} autoComplete="off" value={removalCode} disabled={busy} onChange={e=>setRemovalCode(e.target.value)} placeholder={row.code||row.id}/>
          </label>
          <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
            <button type="button" disabled={busy||!externalStopped||removalCode!==(row.code||row.id)}
              style={{...button,color:'#FFFFFF',background:'#B91C1C',borderColor:'#B91C1C'}} onClick={()=>void remove(row)}>
              {busy?t('Deleting…'):t('Delete permanently')}
            </button>
            <button type="button" style={button} disabled={busy} onClick={closeRemoval}>{t('Cancel')}</button>
          </div>
        </section>}
      </article>)}
      {!readError&&!loading&&<p style={{fontSize:12,color:muted}}>{t('n8n is started and stopped outside Twenty. The health status shows the information recorded by the integration. This information is not checked in real time.')}</p>}
      {rows.length>=100&&<p style={{fontSize:12,color:muted}}>{t('Up to 100 channels are shown. Use the table below to see the rest.')}</p>}
    </section>
    <details style={{background:surface,padding:16,border:'1px solid '+border,borderRadius:10}}>
      <summary style={{cursor:'pointer',fontWeight:600}}>{t('How to connect each channel')}</summary>
      <ol style={{paddingLeft:22,display:'flex',flexDirection:'column',gap:6,fontSize:13}}>
        <li>{t('Create only the mailboxes or numbers this customer uses. The initial status is Inactive.')}</li>
        <li>{t('Configure Gmail, Microsoft 365, or Evolution API separately in n8n.')}</li>
        <li>{t('Verify the channel configuration and confirm it is ACTIVE before sending events from n8n.')}</li>
        <li>{t('Send normalized events to the authenticated Omnichannel endpoint using a single HTTP Request node in n8n.')}</li>
        <li>{t('Set the rules on the Conversation management tab. After testing the workflow, verify the integration and mark the channel active.')}</li>
      </ol>
      <p style={{fontSize:12,color:muted}}>{t('The status is informational until the external workflow checks it. Keep credentials out of these records.')}</p>
    </details>
  </div>;
}
