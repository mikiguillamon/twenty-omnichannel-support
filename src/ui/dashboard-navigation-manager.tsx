import { t } from 'twenty-sdk/front-component';
import { useEffect, useState } from 'react';
import { publishDashboardLink, unpublishDashboardLink, updateDashboardLink } from '../lib/dashboard-navigation.ts';
import {
  createOmnichannelMenuAlias, listOmnichannelMenuEntries, renameOmnichannelMenuEntry,
  type OmnichannelMenuEntry,
} from '../lib/omnichannel-navigation.ts';

import { NavigationIconPicker, NavigationIconPreview } from './navigation-icon-picker.tsx';
import { DEFAULT_NAVIGATION_ICON } from '../lib/navigation-icons.ts';

const pickerField={border:'1px solid var(--omni-line)',borderRadius:6,background:'var(--omni-surface)',color:'inherit',padding:8,width:'100%',boxSizing:'border-box' as const};
const pickerButton={border:'1px solid var(--omni-line)',borderRadius:6,background:'var(--omni-surface)',color:'inherit',padding:7,cursor:'pointer'};
const entryType = {
  PAGE_LAYOUT: 'Page',
  LINK: 'Link',
  OBJECT: 'Native table',
  VIEW: 'Native view',
} satisfies Record<OmnichannelMenuEntry['type'], string>;

type Edit = { id: string; mode: 'rename' | 'alias'; name: string; managed?:boolean; icon?:string; originalIcon?:string };

const styles = `
.omni-menu-manager { display: grid; gap: 1rem; }
.omni-menu-manager__heading, .omni-menu-manager__entry, .omni-menu-manager__buttons {
  display: flex; align-items: center; flex-wrap: wrap; gap: 0.5rem;
}
.omni-menu-manager__heading, .omni-menu-manager__entry { justify-content: space-between; }
.omni-menu-manager__heading h3 { margin: 0; font-size: 1rem; font-weight: 650; }
.omni-menu-manager__list { list-style: none; margin: 0; padding: 0; }
.omni-menu-manager__entry { border-bottom: 1px solid var(--omni-line); min-height: 3.75rem; padding: 0.625rem 0; }
.omni-menu-manager__item { flex: 1 1 13rem; min-width: 0; overflow-wrap: anywhere; }
.omni-menu-manager__item strong { font-size: 0.875rem; }
.omni-menu-manager__meta { margin: 0.25rem 0 0; color: var(--omni-muted); font-size: 0.8125rem; }
.omni-menu-manager__fields { display: grid; gap: 0.75rem; }
.omni-menu-manager__field { display: grid; gap: 0.25rem; min-width: 0; font-size: 0.8125rem; }
.omni-menu-manager__field input {
  border: 1px solid var(--omni-line); border-radius: 0.5rem; min-width: 0; min-height: 2.5rem;
  padding: 0.5rem 0.625rem; color: inherit; background: var(--omni-surface); font: inherit;
}
.omni-menu-manager__field input:focus-visible, .omni-menu-manager__create summary:focus-visible {
  outline: 2px solid var(--omni-focus); outline-offset: 2px;
}
.omni-menu-manager__editor { display: grid; gap: 0.5rem; width: 100%; padding: 0.25rem 0; }
.omni-menu-manager__create { border-top: 1px solid var(--omni-line); padding-top: 0.75rem; max-width: 32rem; }
.omni-menu-manager__create summary { cursor: pointer; font-size: 0.875rem; font-weight: 600; }
.omni-menu-manager__create form { margin-top: 0.75rem; }
.omni-menu-manager__note { margin: 0; color: var(--omni-muted); font-size: 0.875rem; line-height: 1.5; }
.omni-menu-manager__error { margin: 0; color: var(--omni-danger); font-size: 0.875rem; line-height: 1.5; }
`;

function updateError(error: unknown): string {
  const code = error instanceof Error ? error.message : '';
  if (code === 'INVALID_NAME') return t('Enter a name between 1 and 80 characters long.');
  if (code === 'MENU_ALIAS_ALREADY_EXISTS') return t('This folder already contains a link to the same destination. You can rename it in the list.');
  return t('Could not update the shortcut. Check your permission to edit workspace layouts and try again.');
}

export function DashboardNavigationManager() {
  const [items, setItems] = useState<OmnichannelMenuEntry[] | null>(null);
  const [publishName, setPublishName] = useState('');
  const [publishLink, setPublishLink] = useState('');
  const [publishIcon,setPublishIcon]=useState<string>(DEFAULT_NAVIGATION_ICON);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    try {
      setItems(await listOmnichannelMenuEntries());
    } catch {
      setError(t('Could not load the list. Check your permissions in Twenty and select Refresh list.'));
    }
  }

  useEffect(() => { void load(); }, []);

  async function run(action: () => Promise<void>, failure: (error: unknown) => string) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (cause) {
      setError(failure(cause));
    } finally {
      setBusy(false);
    }
  }

  function saveEdit() {
    if (!edit || !edit.name.trim()) return;
    void run(async () => {
      if (edit.mode === 'alias') {
        await createOmnichannelMenuAlias(edit.id, edit.name);
        setNotice(t('Named shortcut created.'));
      } else {
        if(edit.managed)await updateDashboardLink(edit.id,{name:edit.name,...(edit.icon&&edit.icon!==edit.originalIcon?{icon:edit.icon}:{})});
        else await renameOmnichannelMenuEntry(edit.id, edit.name);
        setNotice(t('Shortcut updated.'));
      }
      setEdit(null);
      await load();
    }, updateError);
  }

  function publish() {
    void run(async () => {
      await publishDashboardLink({ name: publishName, link: publishLink, icon:publishIcon });
      setPublishName('');
      setPublishLink('');
      setNotice(t('Dashboard shortcut published.'));
      await load();
    }, cause => {
      if (cause instanceof Error && cause.message === 'ALREADY_PUBLISHED') return t('This dashboard already has a shared shortcut.');
      if (cause instanceof Error && cause.message.startsWith('INVALID_')) {
        return t('Enter a valid name and copy the internal dashboard link.');
      }
      return updateError(cause);
    });
  }

  function remove(id: string) {
    void run(async () => {
      await unpublishDashboardLink(id);
      setConfirmId(null);
      setNotice(t('Shortcut removed from the menu.'));
      await load();
    }, updateError);
  }

  return <section className="omni-menu-manager" aria-label={t('Menu shortcuts')} aria-busy={busy}>
    <style>{styles}</style>
    <div className="omni-menu-manager__heading">
      <h3>{t('Shared shortcuts')}</h3>
      <button type="button" className="omni-admin__button" disabled={busy} onClick={() => void run(load, updateError)}>{t('Refresh list')}</button>
    </div>
    {error && <p className="omni-menu-manager__error" role="alert">{error}</p>}
    {notice && <p className="omni-menu-manager__note" role="status">{notice}</p>}
    {items === null && !error && <p className="omni-menu-manager__note" role="status">{t('Loading shortcuts…')}</p>}
    {items?.length === 0 && <p className="omni-menu-manager__note">{t('Omnichannel shortcuts you add to the workspace menu will appear here.')}</p>}
    {!!items?.length && <ul className="omni-menu-manager__list">
      {items.map(item => {
        const canRename = item.type === 'LINK' || item.type === 'PAGE_LAYOUT';
        return <li key={item.id} className="omni-menu-manager__entry">
          <div className="omni-menu-manager__item">
            <div style={{display:'flex',alignItems:'center',gap:8}}><NavigationIconPreview value={item.icon??DEFAULT_NAVIGATION_ICON}/><strong>{item.name}</strong></div>
            <p className="omni-menu-manager__meta">{t(entryType[item.type])}{item.targetName !== item.name ? ` · ${item.targetName}` : ''}</p>
          </div>
          {edit?.id === item.id ? <form className="omni-menu-manager__editor" onSubmit={event => {
            event.preventDefault();
            saveEdit();
          }}>
            <label className="omni-menu-manager__field">{t('Menu name')}<input maxLength={80} value={edit.name} disabled={busy} required
                onChange={event => setEdit({ ...edit, name: event.target.value })} />
            </label>
            {edit.managed&&<NavigationIconPicker value={edit.icon??''} onChange={icon=>setEdit({...edit,icon})} disabled={busy} field={pickerField} btn={pickerButton}/>}
            {edit.mode === 'alias' && <p className="omni-menu-manager__note">{t('A link to the same destination is added to the menu.')}</p>}
            <div className="omni-menu-manager__buttons">
              <button className="omni-admin__button omni-admin__button--primary" type="submit" disabled={busy || !edit.name.trim()}>
                {edit.mode === 'alias' ? t('Create shortcut') : t('Save name')}
              </button>
              <button className="omni-admin__button" type="button" disabled={busy} onClick={() => setEdit(null)}>{t('Cancel')}</button>
            </div>
          </form> : confirmId === item.id ? <div className="omni-menu-manager__buttons">
            <button className="omni-admin__button" type="button" disabled={busy} onClick={() => remove(item.id)}>{t('Confirm removal')}</button>
            <button className="omni-admin__button" type="button" disabled={busy} onClick={() => setConfirmId(null)}>{t('Cancel')}</button>
          </div> : <div className="omni-menu-manager__buttons">
            <button className="omni-admin__button" type="button" disabled={busy} onClick={() => {
              setError('');
              setNotice('');
              setConfirmId(null);
              setEdit({ id: item.id, mode: canRename ? 'rename' : 'alias', name: canRename ? item.name : '',managed:item.canUnpublish,icon:item.icon??'',originalIcon:item.icon??'' });
            }}>{item.canUnpublish?t('Edit shortcut'):canRename ? t('Rename') : t('Create named shortcut')}</button>
            {item.canUnpublish && <button className="omni-admin__button" type="button" disabled={busy} onClick={() => {
              setEdit(null);
              setConfirmId(item.id);
            }}>{t('Remove')}</button>}
          </div>}
        </li>;
      })}
    </ul>}
    <details className="omni-menu-manager__create">
      <summary>{t('Publish a dashboard shortcut')}</summary>
      <form className="omni-menu-manager__fields" onSubmit={event => {
        event.preventDefault();
        publish();
      }}>
        <label className="omni-menu-manager__field">{t('Shortcut name')}<input disabled={busy} maxLength={80} required value={publishName} onChange={event => setPublishName(event.target.value)} />
        </label>
        <label className="omni-menu-manager__field">{t('Internal dashboard link')}<input disabled={busy} placeholder="/page/…?omniDashboard=…" required value={publishLink} onChange={event => setPublishLink(event.target.value)} />
        </label>
        <NavigationIconPicker value={publishIcon} onChange={setPublishIcon} disabled={busy} field={pickerField} btn={pickerButton}/>
        <div><button type="submit" className="omni-admin__button" disabled={busy || !publishName.trim() || !publishLink.trim()}>{t('Publish shortcut')}</button></div>
      </form>
    </details>
  </section>;
}
