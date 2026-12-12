import { t } from 'twenty-sdk/front-component';
import { useEffect, useRef, useState } from 'react';
import { MetadataApiClient } from 'twenty-client-sdk/metadata';
import { surface } from './surface-tokens.ts';
import { IDS } from '../constants/ids.ts';
import { canManageApplications } from '../lib/admin-navigation.ts';
import {
  buildN8nChanges, n8nConfigurationStatus, n8nDraft, readN8nSnapshot, hasN8nDraftChanges,
  type N8nDraft, type N8nSnapshot,
} from '../lib/n8n-settings.ts';

type StoredSettings = { applicationId: string; snapshot: N8nSnapshot };

async function readSettings(): Promise<StoredSettings> {
  const client = new MetadataApiClient();
  if (!await canManageApplications(client)) throw Error('N8N_SETTINGS_FORBIDDEN');
  const { findOneApplication } = await client.query({
    findOneApplication: {
      __args: { universalIdentifier: IDS.APPLICATION },
      id: true,
      applicationVariables: { key: true, value: true, isSecret: true },
    },
  });
  if (!findOneApplication?.id) throw Error('N8N_SETTINGS_UNAVAILABLE');
  return {
    applicationId: findOneApplication.id,
    snapshot: readN8nSnapshot(findOneApplication.applicationVariables ?? []),
  };
}

const css = `
.omni-n8n {
  display: grid; grid-template-columns: minmax(0, 1fr); gap: ${surface.sectionGap}px;
  max-width: 1120px; min-width: 0; container: omni-n8n / inline-size;
}
.omni-n8n h2 { font-size: 20px; line-height: 1.35; margin: 0 0 4px; font-weight: 650; letter-spacing: -.02em; }
.omni-n8n h3 { font-size: 16px; line-height: 1.4; margin: 0 0 8px; font-weight: 650; }
.omni-n8n p, .omni-n8n li { font-size: 13px; line-height: 1.55; margin: 0; max-width: 80ch; }
.omni-n8n__muted { color: var(--omni-muted); }
.omni-n8n__status {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 20px;
  margin: 0; padding-block: 16px; border-block: 1px solid var(--omni-line); align-items: end;
}
.omni-n8n__status dt { font-size: 12px; color: var(--omni-muted); margin-bottom: 4px; }
.omni-n8n__status dd { margin: 0; font-size: 14px; font-weight: 600; }
.omni-n8n__section { display: grid; grid-template-columns: minmax(0,1fr); gap: ${surface.gap}px; min-width: 0; }
.omni-n8n__section + .omni-n8n__section { border-top: 1px solid var(--omni-line); padding-top: ${surface.sectionGap}px; }
.omni-n8n__inputs { display: grid; min-width: 0; gap: ${surface.gap}px; }
.omni-n8n__field { display: grid; gap: 4px; font-size: 13px; font-weight: 550; min-width: 0; }
.omni-n8n__field input {
  font: inherit; font-weight: 400; line-height: 1.35; box-sizing: border-box;
  padding: ${surface.fieldPadding}; width: 100%; min-width: 0; min-height: ${surface.controlHeight}px;
  background: var(--omni-surface); color: var(--omni-ink); border: 1px solid var(--omni-line);
  border-radius: ${surface.controlRadius}px;
}
.omni-n8n__field input::placeholder { color: var(--omni-muted); opacity: 1; }
.omni-n8n__field small { font-size: 12px; font-weight: 400; line-height: 1.5; color: var(--omni-muted); }
.omni-n8n__check { display: flex; align-items: center; min-height: 32px; gap: 8px; }
.omni-n8n__check input { margin: 0; flex: none; width: 16px; height: 16px; }
.omni-n8n__steps { margin: 0; padding-inline-start: 20px; display: grid; gap: 4px; }
.omni-n8n__details { border-block: 1px solid var(--omni-line); padding-block: 4px; }
.omni-n8n__details summary { cursor: pointer; font-size: 14px; font-weight: 600; padding-block: 8px; }
.omni-n8n__details > div { margin-block: 8px 12px; }
.omni-n8n__error { color: var(--omni-danger); }
@container omni-n8n (min-width: 800px) {
  .omni-n8n__section {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); column-gap: 32px; align-items: start;
  }
}
@container omni-n8n (max-width: 560px) {
  .omni-n8n h2 { font-size: 18px; }
  .omni-n8n__field input, .omni-n8n__check { min-height: 40px; }
  .omni-n8n__status { grid-template-columns: minmax(0, 1fr); }
  .omni-n8n__status dt { margin-bottom: 0; }
}
`;

function SecretField({ label, configured, value, clear, disabled, onValue, onClear }: {
  label: string; configured: boolean; value: string; clear: boolean; disabled: boolean;
  onValue: (value: string) => void; onClear: (value: boolean) => void;
}) {
  return <>
    <label className="omni-n8n__field">{label}
      <input type="password" autoComplete="new-password" value={value}
        disabled={disabled || clear} maxLength={512}
        placeholder={configured ? t('Configured · leave blank to keep it') : t('Enter a new secret')}
        onChange={event => onValue(event.target.value)} />
      <small>{configured ? t('A value is stored. It stays hidden and cannot be retrieved in plain text.') : t('No value has been saved yet.')}{' ' + t('Use at least 16 characters with no spaces.')}</small>
    </label>
    {configured && <label className="omni-n8n__check">
      <input type="checkbox" checked={clear} disabled={disabled || Boolean(value)} onChange={event => onClear(event.target.checked)} />{t('Remove the stored secret when saving')}</label>}
  </>;
}

const validationMessages: Record<string, string> = {
  INVALID_N8N_ORIGIN: 'Enter the public n8n HTTPS URL without credentials, parameters, or fragments.',
  INVALID_N8N_FINGERPRINT: 'The fingerprint must contain 64 hexadecimal characters. Copy the fingerprint field from the n8n node.',
  INVALID_N8N_SECRET: 'New secrets must contain 16–512 printable characters with no spaces.',
  N8N_SECRET_CLEAR_CONFLICT: 'Choose whether to replace or remove the secret.',
};

export function N8nIntegrationSettings() {
  const [stored, setStored] = useState<StoredSettings>();
  const [draft, setDraft] = useState<N8nDraft>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState<{ error: boolean; text: string }>();
  const lock = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setStored(undefined);
    setDraft(undefined);
    setMessage(undefined);
    void readSettings().then(result => {
      if (!active) return;
      setStored(result); setDraft(n8nDraft(result.snapshot));
    }).catch(() => {
      if (active) setMessage({ error: true, text: t('Could not read the app settings. Check the Apps permission and the installed Omnichannel version.') });
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]);

  const patch = <K extends keyof N8nDraft>(key: K, value: N8nDraft[K]) =>
    setDraft(previous => previous ? { ...previous, [key]: value } : previous);

  async function save() {
    if (!stored || !draft || lock.current) return;
    let changes;
    try { changes = buildN8nChanges(stored.snapshot, draft); }
    catch (error) {
      const code = error instanceof Error ? error.message : '';
      setMessage({ error: true, text: t(validationMessages[code] ?? 'Review the values before saving.') });
      return;
    }
    if (!changes.length) { setMessage({ error: false, text: t('No pending changes.') }); return; }
    lock.current = true;
    setSaving(true); setMessage(undefined);
    let completed = 0;
    try {
      const client = new MetadataApiClient();
      if (!await canManageApplications(client)) throw Error('N8N_SETTINGS_FORBIDDEN');
      for (const change of changes) {
        await client.mutation({
          updateOneApplicationVariable: {
            __args: { applicationId: stored.applicationId, key: change.key, value: change.value },
          },
        });
        completed++;
      }
    } catch { /* No request details or secret values are exposed in errors. */ }
    finally {
      // Refetch the stored values even when a write failed; mutations are not atomic.
      try {
        const latest = await readSettings();
        setStored(latest); setDraft(n8nDraft(latest.snapshot));
        setMessage(completed === changes.length
          ? { error: false, text: t('Settings saved and verified in this workspace.') }
          : { error: true, text: t('Saved {completed} of {total} settings. Review the saved values and try again.', { completed, total: changes.length }) });
      } catch {
        setStored(undefined); setDraft(undefined);
        setMessage({ error: true, text: t('Could not verify the save. Reload the settings before trying again.') });
      }
      setSaving(false); lock.current = false;
    }
  }

  const status = stored ? n8nConfigurationStatus(stored.snapshot) : undefined;
  const dirty=Boolean(stored&&draft&&hasN8nDraftChanges(stored.snapshot,draft));
  return <section className="omni-n8n" aria-label={t('n8n integration')} aria-busy={loading || saving}>
    <style>{css}</style>
    <div><h2>{t('n8n integration')}</h2><p className="omni-n8n__muted">{t('Authorize suggested replies and configure how Wait resumes in this workspace.')}</p></div>
    {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'omni-n8n__error' : undefined}>{message.text}</p>}
    {loading && <p role="status" className="omni-n8n__muted">{t('Loading workspace settings…')}</p>}
    {!loading && (!stored || !draft) && <div><button type="button" className="omni-admin__button" onClick={() => setAttempt(n => n + 1)}>{t('Reload')}</button></div>}
    {stored && draft && status && <>
      <dl className="omni-n8n__status">
        <div><dt>{t('Credential for suggested replies')}</dt><dd>{status.paired ? t('Fingerprint configured') : status.proposalConfigured ? t('Legacy key configured') : t('Pairing pending')}</dd></div>
        <div><dt>{t('Wait URL')}</dt><dd>{status.originConfigured ? t('Configured') : t('Pending or invalid')}</dd></div>
        <div><dt>{t('Wait Header Auth')}</dt><dd>{stored.snapshot.waitSecretConfigured ? t('Secret saved') : t('No secret saved')}</dd></div>
      </dl>
      <section className="omni-n8n__section">
        <div><h3>{t('Pair the Twenty credential')}</h3><ol className="omni-n8n__steps">
          <li>{t('In n8n, select the same Twenty API credential you use for messages.')}</li>
          <li>{t('Run') + ' '}<strong>Connection → Get Credential Fingerprint</strong>{' ' + t('in the Omnichannel node.')}</li>
          <li>{t('Copy the') + ' '}<strong>fingerprint</strong>{' ' + t('field and save it here. Repeat this step if you rotate the API key.')}</li>
        </ol></div>
        <label className="omni-n8n__field">{t('Credential fingerprint')}<input value={draft.fingerprint} disabled={saving} maxLength={80} spellCheck={false} autoComplete="off" placeholder={t('64 hexadecimal characters')} onChange={event => patch('fingerprint', event.target.value)} />
          <small>{t('Enter only the fingerprint. It authorizes verification of the proof generated by the node. The Twenty token is still required.')}</small>
        </label>
      </section>
      <section className="omni-n8n__section">
        <div><h3>{t('Review and send from Twenty')}</h3><p className="omni-n8n__muted">{t('Configure Wait with On Webhook Call, POST, and Header Auth. Use the same secret in the X-Omnichannel-Webhook-Secret header.')}</p></div>
        <div className="omni-n8n__inputs">
          <label className="omni-n8n__field">{t('n8n base URL')}<input type="url" value={draft.origin} disabled={saving} maxLength={512} placeholder="https://n8n.example.com" onChange={event => patch('origin', event.target.value)} />
            <small>{t('Public HTTPS URL that serves the n8n webhook-waiting routes.')}</small>
          </label>
          <SecretField label={t('n8n Wait secret')} configured={stored.snapshot.waitSecretConfigured}
            value={draft.waitSecret} clear={draft.clearWaitSecret} disabled={saving}
            onValue={value => patch('waitSecret', value)} onClear={value => patch('clearWaitSecret', value)} />
        </div>
      </section>
      <details className="omni-n8n__details">
        <summary>{t('Compatibility with legacy integrations')}</summary>
        <div className="omni-n8n__section">
          <p className="omni-n8n__muted">{t('The legacy proposal key is needed only if you still send X-Omnichannel-Proposal-Key with a manually configured secret. The current node pairs using a fingerprint.')}</p>
          <div className="omni-n8n__inputs">
            <SecretField label={t('Legacy integration key')} configured={stored.snapshot.legacySecretConfigured}
              value={draft.legacySecret} clear={draft.clearLegacySecret} disabled={saving}
              onValue={value => patch('legacySecret', value)} onClear={value => patch('clearLegacySecret', value)} />
          </div>
        </div>
      </details>
      <div className="omni-admin__action-row">
        <button type="button" className="omni-admin__button omni-admin__button--primary" disabled={saving||!dirty} onClick={() => void save()}>{saving ? t('Saving…') : t('Save settings')}</button>
        <button type="button" className="omni-admin__button" disabled={saving||!dirty} onClick={() => { setDraft(n8nDraft(stored.snapshot)); setMessage(undefined); }}>{t('Discard changes')}</button>
        <span role="status" className="omni-n8n__muted">{dirty?t('Unsaved changes'):t('No pending changes')}</span>
      </div>
      <p className="omni-n8n__muted">{t('The status above reflects saved values. To verify the connection end to end, submit a test proposal and review its Wait execution before sending a real reply.')}</p>
    </>}
  </section>;
}
