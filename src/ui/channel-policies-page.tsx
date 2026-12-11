import { useWorkspaceAppearance, WorkspaceAppearanceBoundary } from './workspace-appearance-context.tsx';
import { workspacePrimary } from '../lib/workspace-appearance.ts';
import { useEffect, useRef, useState } from 'react';
import { t, useColorScheme, openCommandConfirmationModal } from 'twenty-sdk/front-component';
import { IDS } from '../constants/ids.ts';
import { effectivePolicy, getChannels, updateChannelPolicy, validatePolicy, channelPolicyChanged } from '../lib/support-channels.ts';
import type { ChannelPolicy, ChannelType, SupportChannel } from '../lib/support-channels.ts';

const channelLabel:Record<ChannelType,string> = {
  EMAIL:'Email',WHATSAPP:'WhatsApp',INSTAGRAM:'Instagram',TELEGRAM:'Telegram',PHONE:'Calls',
};

export function ChannelPolicies() {
  return <WorkspaceAppearanceBoundary><ChannelPoliciesContent /></WorkspaceAppearanceBoundary>;
}

function ChannelPoliciesContent() {
  const theme=useWorkspaceAppearance()?.theme;
  const dark=useColorScheme()==='dark';
  const [channels,setChannels]=useState<SupportChannel[]>([]);
  const [loading,setLoading]=useState(true);
  const [loadError,setLoadError]=useState('');
  const [revision,setRevision]=useState(0);
  const [selected,setSelected]=useState('');
  const [policy,setPolicy]=useState<ChannelPolicy|null>(null);
  const [initial,setInitial]=useState<ChannelPolicy|null>(null);
  const lock=useRef(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [feedback,setFeedback]=useState('');
  const border=dark?'#455164':'#E1E6ED';
  const muted=dark?'#AAB6C6':'#657385';
  const surface=dark?'#252D38':'#FFFFFF';
  const canvas=dark?'#1D232C':'#F8FAFC';
  const fg=dark?'#F4F6FA':'#20252D';
  const field={padding:'9px 10px',border:'1px solid '+border,borderRadius:7,width:'100%',boxSizing:'border-box' as const,
    background:surface,color:fg,fontSize:13,fontFamily:'inherit'};
  const button={padding:'9px 13px',border:'1px solid '+border,borderRadius:7,background:surface,color:fg,cursor:'pointer',fontSize:13,fontFamily:'inherit'};
  useEffect(()=>{
    let live=true;setLoading(true);setLoadError('');
    getChannels().then(rows=>{if(live)setChannels(rows.sort((a,b)=>(a.name||a.code||'').localeCompare(b.name||b.code||'')));})
      .catch(()=>{if(live)setLoadError(t('Could not load channels. Check your Twenty permissions.'));})
      .finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;};
  },[revision]);
  const current=channels.find(c=>c.id===selected);
  const kind=current?.channelType??'EMAIL';
  const dirty=channelPolicyChanged(initial,policy);
  async function choose(id:string) {
    if(lock.current||saving||loading||id===selected)return;
    if(dirty){
      lock.current=true;
      try{const answer=await openCommandConfirmationModal({title:t('Discard changes?'),subtitle:t('The current channel policy has unsaved changes.'),confirmButtonText:t('Discard'),confirmButtonAccent:'danger'});if(answer!=='confirm')return;}finally{lock.current=false;}
    }
    setSelected(id);setError('');setFeedback('');
    const channel=channels.find(c=>c.id===id);
    const next=channel?effectivePolicy(channel):null;
    setPolicy(next);setInitial(next);
  }
  function setValue<K extends keyof ChannelPolicy>(key:K,value:ChannelPolicy[K]){
    setPolicy(old=>old?{...old,[key]:value}:old);
  }
  async function save(){
    if(!current||!policy||!dirty||lock.current||loading||loadError)return;
    const issue=validatePolicy(policy,kind);
    if(issue){setError(issue);return;}
    lock.current=true;setSaving(true);setError('');setFeedback('');
    try {
      await updateChannelPolicy(current.id,kind,policy);
      setInitial({...policy});
      setFeedback(t('Settings saved. Omnichannel will apply continuity and reopening rules automatically when it logs new messages.'));
      setRevision(n=>n+1);
    }catch {
      setError(t('Could not save. Check the permissions and make sure the workspace schema is up to date.'));
    }finally {lock.current=false;setSaving(false);}
  }
  return <div style={{padding:'20px 22px 24px',background:canvas,color:fg,fontFamily:'inherit',minHeight:'100%',display:'flex',flexDirection:'column',gap:16}}>
    <header>
      <h1 style={{fontSize:22,fontWeight:650,margin:0,letterSpacing:'-0.02em'}}>{t('Conversation management by channel')}</h1>
      <p style={{fontSize:13,color:muted}}>{t('The Omnichannel API applies these rules and looks up the conversation when it receives a new message. If you use AI-based semantic classification, it runs externally.')}</p>
    </header>
    {loading&&<p>{t('Loading channels…')}</p>}
    {loadError&&<div role="alert">{loadError} <button type="button" style={button} onClick={()=>setRevision(n=>n+1)}>{t('Retry')}</button></div>}
    {!loading&&!loadError&&channels.length===0&&<p>{t('Create a channel before configuring its conversation rules.')}</p>}
    {!loading&&!loadError&&channels.length>0&&<>
      <label>{t('Channel')}<select style={field} value={selected} disabled={saving} onChange={e=>void choose(e.target.value)}>
          <option value="">{t('Select a channel…')}</option>
          {channels.map(ch=><option key={ch.id} value={ch.id}>{ch.name||ch.code||t('Channel')} ({t(channelLabel[ch.channelType??'EMAIL'])})</option>)}
        </select>
      </label>
      {current&&policy&&<fieldset disabled={saving} style={{background:surface,border:'1px solid '+border,borderRadius:10,padding:16,display:'flex',flexDirection:'column',gap:15}}>
        <div>
          <strong>{current.name||current.code||t('Channel')}</strong>
          <p style={{fontSize:12,color:muted}}>{t(channelLabel[kind])} · {current.code||t('No code')}{' ' + t('· Status') + ' '}{current.status||'DISABLED'}</p>
        </div>
        <label>{t('Grouping strategy')}<select style={field} value={policy.groupingMode} onChange={e=>setValue('groupingMode',e.target.value as ChannelPolicy['groupingMode'])}>
            {kind==='EMAIL'?<>
              <option value="THREAD">{t('One conversation per email thread (recommended)')}</option>
              <option value="MESSAGE">{t('One conversation per incoming email')}</option>
              <option value="MANUAL">{t('Manual decision')}</option>
            </>:<>
              <option value="HYBRID">{t('Automatic grouping by identity and continuity (recommended)')}</option>
              <option value="SESSION">{t('Group by activity session')}</option>
              <option value="MESSAGE">{t('One conversation per incoming message')}</option>
              <option value="MANUAL">{t('Manual decision')}</option>
            </>}
          </select>
        </label>
        {kind!=='EMAIL'&&<p style={{fontSize:12,color:muted,margin:0}}>{t('With automatic grouping, Twenty keeps messages in the same thread for the same contact and channel when exactly one conversation matches within the continuity window. Automatic notifications can also continue the thread. When multiple conversations match, Twenty follows the ambiguity policy. Resolved conversations only reopen within the specified window and move to an active status. Semantic classification is handled outside the app.')}</p>}
        {kind==='EMAIL'&&<p style={{fontSize:12,color:muted,margin:0}}>{t('By thread: the original email and its replies are stored in one conversation using the thread ID or provider headers. By message: each incoming email starts a conversation, and replies to that email must link to the same conversation.')}</p>}
        {kind!=='EMAIL'&&policy.groupingMode!=='MANUAL'&&<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(185px,1fr))',gap:12}}>
          <label>{t('Activity continuity (hours)')}<input type="number" min={1} max={8760} step={1} value={policy.continuationHours} style={field}
              onChange={e=>setValue('continuationHours',Number(e.target.value))}/>
          </label>
          <label>{t('Reopening window (hours)')}<input type="number" min={0} max={8760} step={1} value={policy.reopenHours} style={field}
              onChange={e=>setValue('reopenHours',Number(e.target.value))}/>
          </label>
        </div>}
        {policy.groupingMode==='HYBRID'&&<label style={{display:'flex',gap:9,alignItems:'center'}}>
          <input type="checkbox" checked={policy.semanticClassification} onChange={e=>setValue('semanticClassification',e.target.checked)}/>{t('Consult an n8n classifier if the subject is unclear')}</label>}
        {policy.groupingMode==='HYBRID'&&policy.semanticClassification&&<label>{t('Minimum confidence (')}{Math.round(policy.minClassificationConfidence*100)} %)
          <input type="range" style={{width:'100%'}} min={50} max={100} step={5}
            value={Math.round(policy.minClassificationConfidence*100)}
            onChange={e=>setValue('minClassificationConfidence',Number(e.target.value)/100)}/>
        </label>}
        <label>{t('If a match cannot be determined confidently')}<select style={field} value={policy.ambiguousAction}
            onChange={e=>setValue('ambiguousAction',e.target.value as ChannelPolicy['ambiguousAction'])}>
            <option value="REVIEW">{t('Send for review and keep the message')}</option>
            <option value="NEW">{t('Create a separate conversation')}</option>
          </select>
        </label>
        {policy.groupingMode!=='MANUAL'&&<label style={{display:'flex',gap:9,alignItems:'center'}}>
          <input type="checkbox" checked={policy.autoCloseEnabled} onChange={e=>setValue('autoCloseEnabled',e.target.checked)}/>{t('Allow an external workflow to close inactive conversations')}</label>}
        {policy.groupingMode!=='MANUAL'&&policy.autoCloseEnabled&&<label>{t('Days of inactivity before closing')}<input type="number" min={1} max={365} step={1} style={field} value={policy.autoCloseDays}
            onChange={e=>setValue('autoCloseDays',Number(e.target.value))}/>
        </label>}
        <p style={{fontSize:12,color:muted,margin:0}}>{t('HUMAN_REQUIRED conversations must be closed manually. Inactivity settings are independent of WhatsApp or Telegram limits. If a reply quotes a known message, look up its conversation before applying timing rules.')}</p>
        {error&&<p role="alert" style={{fontSize:13,color:'#DC2626'}}>{error}</p>}
        {feedback&&<p role="status" style={{fontSize:13,color:dark?'#86EFAC':'#166534'}}>{feedback}</p>}
        <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}><button type="button" style={{...button,...workspacePrimary(theme,'#4354CB')}} disabled={saving||!dirty} onClick={()=>void save()}>{saving?t('Saving…'):t('Save settings')}</button><button type="button" style={button} disabled={saving||!dirty} onClick={()=>{setPolicy(initial);setError('');setFeedback('');}}>{t('Discard changes')}</button><span role="status" style={{fontSize:12,color:muted}}>{dirty?t('Unsaved changes'):t('No pending changes')}</span></div>
      </fieldset>}
    </>}
    {channels.length>=100&&<p style={{fontSize:12,color:muted}}>{t('Up to 100 channels are shown. Use the native table to see the rest.')}</p>}
  </div>;
}
