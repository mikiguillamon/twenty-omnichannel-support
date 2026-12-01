import test from 'node:test';
import assert from 'node:assert/strict';
import {
  N8N_VARIABLES, readN8nSnapshot, n8nDraft, buildN8nChanges, n8nConfigurationStatus,
  normalizeN8nOrigin, normalizeN8nFingerprint,
} from '../src/lib/n8n-settings.ts';

const fingerprint = 'a'.repeat(64);
const variables = [
  { key: N8N_VARIABLES.origin, value: 'https://n8n.example.com', isSecret: false },
  { key: N8N_VARIABLES.fingerprint, value: fingerprint, isSecret: false },
  { key: N8N_VARIABLES.waitSecret, value: '********', isSecret: true },
  { key: N8N_VARIABLES.legacySecret, value: '', isSecret: true },
];
test('reads workspace configuration without exposing stored secret or mask in drafts', () => {
  const snapshot = readN8nSnapshot(variables);
  assert.deepEqual(snapshot, { origin: 'https://n8n.example.com', fingerprint, waitSecretConfigured: true, legacySecretConfigured: false });
  assert.equal(n8nDraft(snapshot).waitSecret, '');
  assert.deepEqual(buildN8nChanges(snapshot, n8nDraft(snapshot)), []);
  assert.throws(() => readN8nSnapshot(variables.slice(0, 3)), /N8N_VARIABLES_UNAVAILABLE/);
  assert.throws(() => readN8nSnapshot(variables.map(v => v.key === N8N_VARIABLES.waitSecret ? {...v,isSecret:false} : v)), /N8N_VARIABLES_UNAVAILABLE/);
});
test('origin and fingerprint are normalized and invalid targets rejected', () => {
  assert.equal(normalizeN8nOrigin(' https://n8n.example.com/n8n/ '), 'https://n8n.example.com/n8n');
  for (const url of ['http://n8n.example.com', 'https://127.0.0.1', 'https://[::1]', 'https://localhost', 'https://user:pass@n8n.example.com', 'https://n8n.example.com/?q=1', 'https://n8n.example.com/#fragment']) assert.equal(normalizeN8nOrigin(url), null);
  assert.equal(normalizeN8nFingerprint('A'.repeat(64)), fingerprint);
  assert.equal(normalizeN8nFingerprint('sk-secret'), null);
});
test('only changed variables are written and explicit clearing is required', () => {
  const saved = readN8nSnapshot(variables);
  const draft = n8nDraft(saved);
  assert.deepEqual(buildN8nChanges(saved, {...draft,origin:'https://new.example.com'}), [{key:N8N_VARIABLES.origin,value:'https://new.example.com'}]);
  assert.deepEqual(buildN8nChanges(saved, {...draft,clearWaitSecret:true}), [{key:N8N_VARIABLES.waitSecret,value:''}]);
  assert.deepEqual(buildN8nChanges(saved, {...draft,waitSecret:'new-secret-123456789'}), [{key:N8N_VARIABLES.waitSecret,value:'new-secret-123456789'}]);
  assert.throws(() => buildN8nChanges(saved, {...draft,waitSecret:'abc\r\nheader'}), /INVALID_N8N_SECRET/);
  assert.throws(() => buildN8nChanges(saved, {...draft,waitSecret:'new-secret-123456789',clearWaitSecret:true}), /N8N_SECRET_CLEAR_CONFLICT/);
});
test('configured status distinguishes the fingerprint, legacy secret and origin', () => {
  const saved = readN8nSnapshot(variables);
  assert.deepEqual(n8nConfigurationStatus(saved), { paired:true,originConfigured:true,proposalConfigured:true });
  assert.deepEqual(n8nConfigurationStatus({...saved,fingerprint:'',origin:'',legacySecretConfigured:true}), { paired:false,originConfigured:false,proposalConfigured:true });
});
