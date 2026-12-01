/** Workspace-only settings. Secret values read from Twenty are masked. */
export const N8N_VARIABLES = {
  origin: 'OMNICHANNEL_N8N_ORIGIN',
  fingerprint: 'OMNICHANNEL_N8N_CREDENTIAL_FINGERPRINT',
  waitSecret: 'OMNICHANNEL_N8N_WAIT_SECRET',
  legacySecret: 'OMNICHANNEL_N8N_PROPOSAL_SECRET',
} as const;

export type N8nVariableKey = typeof N8N_VARIABLES[keyof typeof N8N_VARIABLES];
export type N8nSnapshot = {
  origin: string;
  fingerprint: string;
  waitSecretConfigured: boolean;
  legacySecretConfigured: boolean;
};
export type N8nDraft = {
  origin: string;
  fingerprint: string;
  waitSecret: string;
  legacySecret: string;
  clearWaitSecret: boolean;
  clearLegacySecret: boolean;
};
export type N8nChange = { key: N8nVariableKey; value: string };
type Variable = { key: string; value?: unknown; isSecret?: boolean | null };

export function readN8nSnapshot(variables: readonly Variable[]): N8nSnapshot {
  function read(key: N8nVariableKey, secret: boolean): string {
    const field = variables.find(item => item.key === key);
    if (!field || field.isSecret !== secret) throw Error('N8N_VARIABLES_UNAVAILABLE');
    return typeof field.value === 'string' ? field.value : '';
  }
  return {
    origin: read(N8N_VARIABLES.origin, false),
    fingerprint: read(N8N_VARIABLES.fingerprint, false),
    waitSecretConfigured: Boolean(read(N8N_VARIABLES.waitSecret, true).trim()),
    legacySecretConfigured: Boolean(read(N8N_VARIABLES.legacySecret, true).trim()),
  };
}

export function n8nDraft(snapshot: N8nSnapshot): N8nDraft {
  return {
    origin: snapshot.origin, fingerprint: snapshot.fingerprint,
    waitSecret: '', legacySecret: '', clearWaitSecret: false, clearLegacySecret: false,
  };
}

/** Matches the server's HTTPS base URL constraints; DNS is checked at callback time. */
export function normalizeN8nOrigin(input: string): string | null {
  const value = input.trim();
  if (!value) return '';
  if (!value.startsWith('https://') || /[\s\\]/.test(value)) return null;
  try {
    const url = new URL(value);
    const host = url.hostname;
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
      !host.includes('.') || /^\d+(?:\.\d+){3}$/.test(host) || host.startsWith('[')) return null;
    return url.origin + url.pathname.replace(/\/+$/, '');
  } catch { return null; }
}

export function normalizeN8nFingerprint(input: string): string | null {
  const value = input.trim().toLowerCase();
  return !value || /^[a-f0-9]{64}$/.test(value) ? value : null;
}

export function n8nConfigurationStatus(snapshot: N8nSnapshot) {
  const paired = Boolean(normalizeN8nFingerprint(snapshot.fingerprint));
  const originConfigured = Boolean(normalizeN8nOrigin(snapshot.origin));
  return { paired, originConfigured, proposalConfigured: paired || snapshot.legacySecretConfigured };
}

export function buildN8nChanges(snapshot: N8nSnapshot, draft: N8nDraft): N8nChange[] {
  const origin = normalizeN8nOrigin(draft.origin);
  const fingerprint = normalizeN8nFingerprint(draft.fingerprint);
  if (origin === null) throw Error('INVALID_N8N_ORIGIN');
  if (fingerprint === null) throw Error('INVALID_N8N_FINGERPRINT');
  const changes: N8nChange[] = [];
  if (origin !== snapshot.origin) changes.push({ key: N8N_VARIABLES.origin, value: origin });
  if (fingerprint !== snapshot.fingerprint) changes.push({ key: N8N_VARIABLES.fingerprint, value: fingerprint });
  function secret(key: N8nVariableKey, value: string, clear: boolean, configured: boolean) {
    if (clear && value) throw Error('N8N_SECRET_CLEAR_CONFLICT');
    if (clear && configured) changes.push({ key, value: '' });
    if (value) {
      // New secrets are printable HTTP header values, without whitespace/control characters.
      if (!/^[\x21-\x7e]{16,512}$/.test(value)) throw Error('INVALID_N8N_SECRET');
      changes.push({ key, value });
    }
  }
  secret(N8N_VARIABLES.waitSecret, draft.waitSecret, draft.clearWaitSecret, snapshot.waitSecretConfigured);
  secret(N8N_VARIABLES.legacySecret, draft.legacySecret, draft.clearLegacySecret, snapshot.legacySecretConfigured);
  return changes;
}

/** Includes invalid and incomplete edits, so a save action can show validation. */
export function hasN8nDraftChanges(snapshot:N8nSnapshot,draft:N8nDraft):boolean{
  const initial=n8nDraft(snapshot);
  return (Object.keys(initial) as (keyof N8nDraft)[]).some(key=>initial[key]!==draft[key]);
}
