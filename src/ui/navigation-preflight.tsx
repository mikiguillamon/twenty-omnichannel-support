import { surface } from './surface-tokens.ts';
import { t } from 'twenty-sdk/front-component';
import { useState } from 'react';
import { inspectLegacyNavigation, preserveWorkspaceNavigation } from '../lib/navigation-preflight.ts';

export function NavigationPreflight(){
  const [count,setCount]=useState<number|null>(null);
  const [others,setOthers]=useState(0);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  async function inspect(){
    setBusy(true);setError('');setNotice('');
    try{
      const result=await inspectLegacyNavigation();
      setCount(result.toMove.length);
      setOthers(result.totalChildren-result.childrenOwnedByApp-result.toMove.length);
      setNotice(result.folderId
        ?t('Shortcuts in the former Omnichannel folder have been checked.')
        :t('The former folder is gone. There are no links to prepare.'));
    }catch{
      setError(t('Could not read the navigation menu. Check the Apps permission and try again.'));
    }finally{setBusy(false);}
  }
  async function preserve(){
    setBusy(true);setError('');setNotice('');
    try{
      const moved=await preserveWorkspaceNavigation();
      const result=await inspectLegacyNavigation();
      setCount(result.toMove.length);
      setOthers(result.totalChildren-result.childrenOwnedByApp-result.toMove.length);
      setNotice(moved?moved+(' ' + t('shared shortcuts moved to the root. All shortcuts were preserved.')):
        t('There were no shared shortcuts left to move.'));
    }catch{
      setError(t('Some links could not be moved. Existing links were preserved. Inspect the menu again before retrying.'));
    }finally{setBusy(false);}
  }
  return <section aria-label={t('Prepare menu migration')} style={{
    border: '1px solid var(--omni-line)', borderRadius: surface.panelRadius, background: 'var(--omni-surface)',
    padding: 16, display: 'flex', flexDirection: 'column', gap: surface.gap, maxWidth: 820,
  }}>
    <strong style={{fontSize:16}}>{t('Prepare the menu for Omnichannel 1.0')}</strong>
    <p style={{fontSize:13,lineHeight:1.55,margin:0,color:'var(--omni-muted)'}}>{t('When the app removes a folder, Twenty also deletes the links still inside it. This step finds shared shortcuts that the workspace created in the former Omnichannel folder and lets you move them to the root while preserving their destinations and IDs. Omnichannel’s own shortcuts are left intact.')}</p>
    <div style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}>
      <button type="button" className="omni-admin__button" disabled={busy} onClick={()=>void inspect()}>
        {busy?t('Checking…'):t('Inspect menu')}
      </button>
      {count!==null&&count>0&&<button type="button" className="omni-admin__button" disabled={busy} onClick={()=>void preserve()}>{t('Protect') + ' '}{count} {' ' + t('shared shortcuts')}</button>}
    </div>
    {count!==null&&<span role="status" style={{fontSize:12}}>{t('Pending shared shortcuts:') + ' '}{count}. {others>0?
        (t('There are') + ' ')+others+(' ' + t('additional items, which may be personal, to review from the Twenty menu.')):''}
    </span>}
    {notice&&<span role="status" style={{fontSize:12}}>{notice}</span>}
    {error&&<p role="alert" style={{fontSize:12,color:'var(--omni-danger)',margin:0}}>{error}</p>}
  </section>;
}
