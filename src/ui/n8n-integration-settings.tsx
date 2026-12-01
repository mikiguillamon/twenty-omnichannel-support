import { useEffect, useRef, useState } from 'react';
import { MetadataApiClient } from 'twenty-client-sdk/metadata';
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
.omni-n8n { max-width: 760px; display: grid; gap: 20px; min-width: 0; }
.omni-n8n h2 { font-size: 1.25rem; line-height: 1.35; margin: 0 0 6px; font-weight: 650; }
.omni-n8n h3 { font-size: .9375rem; line-height: 1.4; margin: 0 0 6px; font-weight: 650; }
.omni-n8n p, .omni-n8n li { font-size: .875rem; line-height: 1.6; margin: 0; }
.omni-n8n__muted { color: var(--omni-muted); }
.omni-n8n__status { margin: 0; display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%, 170px),1fr)); gap: 12px 20px; padding: 14px 0; border-block: 1px solid var(--omni-line); }
.omni-n8n__status dt { font-size: .8125rem; color: var(--omni-muted); margin-bottom: 4px; }
.omni-n8n__status dd { margin: 0; font-size: .875rem; font-weight: 600; overflow-wrap: anywhere; }
.omni-n8n__section { display: grid; gap: 12px; min-width: 0; }
.omni-n8n__field { display: grid; gap: 5px; font-size: .875rem; font-weight: 600; min-width: 0; }
.omni-n8n__field input { font: inherit; font-weight: 400; box-sizing: border-box; padding: 9px 11px; width: 100%; min-width: 0; min-height: 40px; background: var(--omni-surface); color: var(--omni-ink); border: 1px solid var(--omni-line); border-radius: 6px; }
.omni-n8n__field input::placeholder { color: var(--omni-muted); opacity: 1; }
.omni-n8n__field small { font-size: .8125rem; font-weight: 400; line-height: 1.5; color: var(--omni-muted); }
.omni-n8n__field input:focus-visible, .omni-n8n summary:focus-visible, .omni-n8n input[type='checkbox']:focus-visible { outline: 2px solid var(--omni-focus); outline-offset: 2px; }
.omni-n8n__check { display: flex; align-items: center; min-height: 32px; gap: 8px; font-size: .875rem; }
.omni-n8n__steps { margin: 0; padding-inline-start: 1.25rem; display: grid; gap: 5px; }
.omni-n8n__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.omni-n8n__details { border-top: 1px solid var(--omni-line); padding-top: 12px; }
.omni-n8n__details summary { cursor: pointer; font-size: .875rem; font-weight: 600; padding-block: 6px; }
.omni-n8n__details > div { margin-block-start: 12px; }
.omni-n8n__error { color: var(--omni-danger); }
`;

function SecretField({ label, configured, value, clear, disabled, onValue, onClear }: {
  label: string; configured: boolean; value: string; clear: boolean; disabled: boolean;
  onValue: (value: string) => void; onClear: (value: boolean) => void;
}) {
  return <>
    <label className="omni-n8n__field">{label}
      <input type="password" autoComplete="new-password" value={value}
        disabled={disabled || clear} maxLength={512}
        placeholder={configured ? 'Configurado · deja vacío para conservarlo' : 'Introduce un secreto nuevo'}
        onChange={event => onValue(event.target.value)} />
      <small>{configured ? 'Hay un valor guardado. No se muestra ni se recupera en claro.' : 'Todavía no hay un valor guardado.'} Usa al menos 16 caracteres sin espacios.</small>
    </label>
    {configured && <label className="omni-n8n__check">
      <input type="checkbox" checked={clear} disabled={disabled || Boolean(value)} onChange={event => onClear(event.target.checked)} />
      Eliminar el secreto guardado al guardar
    </label>}
  </>;
}

const validationMessages: Record<string, string> = {
  INVALID_N8N_ORIGIN: 'Introduce la URL HTTPS pública de n8n, sin credenciales, parámetros ni fragmentos.',
  INVALID_N8N_FINGERPRINT: 'La huella debe tener 64 caracteres hexadecimales. Copia fingerprint desde el nodo de n8n.',
  INVALID_N8N_SECRET: 'Los secretos nuevos deben tener entre 16 y 512 caracteres imprimibles, sin espacios.',
  N8N_SECRET_CLEAR_CONFLICT: 'No puedes sustituir y eliminar un secreto a la vez.',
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
      if (active) setMessage({ error: true, text: 'No se pudieron leer los ajustes de la aplicación. Comprueba el permiso de aplicaciones y la versión instalada de Omnichannel.' });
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
      setMessage({ error: true, text: validationMessages[code] ?? 'Revisa los valores antes de guardar.' });
      return;
    }
    if (!changes.length) { setMessage({ error: false, text: 'No hay cambios pendientes.' }); return; }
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
          ? { error: false, text: 'Ajustes guardados y comprobados en este workspace.' }
          : { error: true, text: 'Se guardaron ' + completed + ' de ' + changes.length + ' ajustes. Revisa los valores guardados e inténtalo de nuevo.' });
      } catch {
        setStored(undefined); setDraft(undefined);
        setMessage({ error: true, text: 'No se pudo comprobar el resultado del guardado. Vuelve a cargar los ajustes antes de reintentar.' });
      }
      setSaving(false); lock.current = false;
    }
  }

  const status = stored ? n8nConfigurationStatus(stored.snapshot) : undefined;
  const dirty=Boolean(stored&&draft&&hasN8nDraftChanges(stored.snapshot,draft));
  return <section className="omni-n8n" aria-label="Integración n8n" aria-busy={loading || saving}>
    <style>{css}</style>
    <div><h2>Integración n8n</h2><p className="omni-n8n__muted">Autoriza las propuestas de respuesta y configura la reanudación de Wait en este workspace.</p></div>
    {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'omni-n8n__error' : undefined}>{message.text}</p>}
    {loading && <p role="status" className="omni-n8n__muted">Leyendo configuración del workspace…</p>}
    {!loading && (!stored || !draft) && <div><button type="button" className="omni-admin__button" onClick={() => setAttempt(n => n + 1)}>Volver a cargar</button></div>}
    {stored && draft && status && <>
      <dl className="omni-n8n__status">
        <div><dt>Credencial para propuestas</dt><dd>{status.paired ? 'Huella configurada' : status.proposalConfigured ? 'Clave anterior configurada' : 'Pendiente de emparejar'}</dd></div>
        <div><dt>URL de Wait</dt><dd>{status.originConfigured ? 'Configurada' : 'Pendiente o no válida'}</dd></div>
        <div><dt>Header Auth de Wait</dt><dd>{stored.snapshot.waitSecretConfigured ? 'Secreto guardado' : 'Sin secreto guardado'}</dd></div>
      </dl>
      <section className="omni-n8n__section">
        <div><h3>Emparejar la credencial Twenty</h3><ol className="omni-n8n__steps">
          <li>En n8n, selecciona la misma credencial Twenty API que usas para los mensajes.</li>
          <li>Ejecuta <strong>Connection → Get Credential Fingerprint</strong> en el nodo Omnichannel.</li>
          <li>Copia el campo <strong>fingerprint</strong> y guárdalo aquí. Repite el paso si rotas la API key.</li>
        </ol></div>
        <label className="omni-n8n__field">Huella de la credencial
          <input value={draft.fingerprint} disabled={saving} maxLength={80} spellCheck={false} autoComplete="off" placeholder="64 caracteres hexadecimales" onChange={event => patch('fingerprint', event.target.value)} />
          <small>No introduzcas la API key. La huella autoriza la prueba derivada por el nodo; no sustituye al token de Twenty.</small>
        </label>
      </section>
      <section className="omni-n8n__section">
        <div><h3>Revisión y envío desde Twenty</h3><p className="omni-n8n__muted">Configura Wait con On Webhook Call, POST y Header Auth. Usa la cabecera X-Omnichannel-Webhook-Secret con el mismo secreto.</p></div>
        <label className="omni-n8n__field">URL base de n8n
          <input type="url" value={draft.origin} disabled={saving} maxLength={512} placeholder="https://n8n.example.com" onChange={event => patch('origin', event.target.value)} />
          <small>URL HTTPS pública que sirve las rutas webhook-waiting de n8n.</small>
        </label>
        <SecretField label="Secreto de Wait de n8n" configured={stored.snapshot.waitSecretConfigured}
          value={draft.waitSecret} clear={draft.clearWaitSecret} disabled={saving}
          onValue={value => patch('waitSecret', value)} onClear={value => patch('clearWaitSecret', value)} />
      </section>
      <details className="omni-n8n__details">
        <summary>Compatibilidad con integraciones anteriores</summary>
        <div className="omni-n8n__section">
          <p className="omni-n8n__muted">La clave anterior de propuestas solo se necesita si todavía envías X-Omnichannel-Proposal-Key con un secreto manual. No es necesaria para el nodo actual emparejado mediante huella.</p>
          <SecretField label="Clave de integración anterior" configured={stored.snapshot.legacySecretConfigured}
            value={draft.legacySecret} clear={draft.clearLegacySecret} disabled={saving}
            onValue={value => patch('legacySecret', value)} onClear={value => patch('clearLegacySecret', value)} />
        </div>
      </details>
      <div className="omni-n8n__actions">
        <button type="button" className="omni-admin__button omni-admin__button--primary" disabled={saving||!dirty} onClick={() => void save()}>{saving ? 'Guardando…' : 'Guardar ajustes'}</button>
        <button type="button" className="omni-admin__button" disabled={saving||!dirty} onClick={() => { setDraft(n8nDraft(stored.snapshot)); setMessage(undefined); }}>Descartar cambios</button>
        <span role="status" className="omni-n8n__muted">{dirty?'Cambios sin guardar':'Sin cambios pendientes'}</span>
      </div>
      <p className="omni-n8n__muted">El estado anterior refleja los valores guardados, no una prueba de conectividad. Para probar de extremo a extremo, registra una propuesta de prueba y revisa su ejecución de Wait antes de utilizar un envío real.</p>
    </>}
  </section>;
}
