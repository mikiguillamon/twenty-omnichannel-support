import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { t, useColorScheme } from 'twenty-sdk/front-component';
import { MetadataApiClient } from 'twenty-client-sdk/metadata';
import { surface } from './surface-tokens.ts';
import { IDS } from '../constants/ids.ts';
import { canManageApplications } from '../lib/admin-navigation.ts';
import type { DashboardTheme } from '../lib/dashboard-theme.ts';
import { parseWorkspaceAppearance, serializeWorkspaceAppearance, WORKSPACE_APPEARANCE_VARIABLE } from '../lib/workspace-appearance.ts';
import { WorkspaceColorFields } from './workspace-color-fields.tsx';
import { useWorkspaceAppearance } from './workspace-appearance-context.tsx';

async function readAppearance(client: MetadataApiClient) {
  if (!await canManageApplications(client)) throw Error('WORKSPACE_APPEARANCE_FORBIDDEN');
  const { findOneApplication: app } = await client.query({
    findOneApplication: {
      __args: { universalIdentifier: IDS.APPLICATION },
      id: true,
      applicationVariables: { key: true, value: true, isSecret: true },
    },
  });
  const variable = app?.applicationVariables?.find(item => item.key === WORKSPACE_APPEARANCE_VARIABLE);
  if (!app?.id || !variable || variable.isSecret) throw Error('WORKSPACE_APPEARANCE_UNAVAILABLE');
  return { applicationId: app.id, theme: parseWorkspaceAppearance(variable.value) };
}

const control: CSSProperties = {
  color: 'var(--omni-ink)', background: 'var(--omni-surface)', border: '1px solid var(--omni-line)',
  borderRadius: surface.controlRadius, padding: surface.fieldPadding, minHeight: surface.controlHeight,
  fontFamily: 'inherit', fontSize: 13, lineHeight: 1.35, fontWeight: 400, boxSizing: 'border-box',
  minWidth: 0, maxWidth: '100%', cursor: 'pointer',
};

export function WorkspaceAppearanceSettings() {
  const dark = useColorScheme() === 'dark';
  const workspace = useWorkspaceAppearance();
  const [stored, setStored] = useState<Awaited<ReturnType<typeof readAppearance>>>();
  const [draft, setDraft] = useState<DashboardTheme>();
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const lock = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void readAppearance(new MetadataApiClient()).then(result => {
      if (!active) return;
      setStored(result);
      setDraft(result.theme);
    }).catch(() => {
      if (active) setError(t('Could not read the app settings. Check the Apps permission and the installed Omnichannel version.'));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]);

  const value = serializeWorkspaceAppearance(draft);
  const dirty = Boolean(stored && serializeWorkspaceAppearance(stored.theme) !== value);

  async function save() {
    if (!stored || !dirty || lock.current) return;
    lock.current = true;
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const client = new MetadataApiClient();
      if (!await canManageApplications(client)) throw Error('WORKSPACE_APPEARANCE_FORBIDDEN');
      try {
        await client.mutation({
          updateOneApplicationVariable: {
            __args: { applicationId: stored.applicationId, key: WORKSPACE_APPEARANCE_VARIABLE, value },
          },
        });
      } catch {
        // The request may have committed even if the client lost the response.
      }
      const confirmed = await readAppearance(client);
      setStored(confirmed);
      workspace?.applySavedTheme(confirmed.theme);
      if (serializeWorkspaceAppearance(confirmed.theme) !== value) throw Error('WORKSPACE_APPEARANCE_NOT_SAVED');
      setDraft(confirmed.theme);
      setSaved(true);
    } catch {
      setError(t('Could not save workspace appearance. Check your permissions and try again.'));
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  return <section aria-label={t('Workspace appearance')} aria-busy={loading || saving} style={{ maxWidth: 960 }}>
    <h2 className="omni-admin__subtitle">{t('Workspace appearance')}</h2>
    <p style={{ color: 'var(--omni-muted)', fontSize: 13, margin: '4px 0 20px' }}>
      {t('These colors are shared by all dashboards and Omnichannel pages in this workspace.')}
    </p>
    {loading && <p role="status">{t('Loading workspace settings…')}</p>}
    {error && <p className="omni-admin__error" role="alert">{error}</p>}
    {!loading && !stored && <button className="omni-admin__button" type="button" onClick={() => setAttempt(n => n + 1)}>{t('Retry')}</button>}
    {stored && <form onSubmit={event => { event.preventDefault(); void save(); }}>
      <fieldset disabled={saving} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <WorkspaceColorFields theme={draft} dark={dark} styles={{ field: { ...control, width: '100%', height: surface.controlHeight }, btn: control }}
          onChange={next => { setDraft(next); setSaved(false); }} />
        <div className="omni-admin__action-row" style={{ borderTop: '1px solid var(--omni-line)', marginTop: surface.sectionGap, paddingTop: 16 }}>
          <button type="submit" className="omni-admin__button omni-admin__button--primary" disabled={!dirty}>{saving ? t('Saving…') : t('Save settings')}</button>
          <button type="button" className="omni-admin__button" disabled={!dirty}
            onClick={() => { setDraft(stored.theme); setError(''); setSaved(false); }}>{t('Discard changes')}</button>
        </div>
      </fieldset>
    </form>}
    {saved && <p role="status">{t('Settings saved and verified in this workspace.')}</p>}
  </section>;
}
