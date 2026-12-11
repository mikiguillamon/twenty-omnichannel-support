import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { editorFromFaq, faqEditorPayload, filterFaqs, unansweredFaqFilter, unansweredFaqs } from '../src/lib/faq-manager.ts';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('FAQ filters combine scope, standard tag and a literal custom tag', () => {
  const base = { scopeTags: ['GENERAL'], tags: ['URGENTE'], question: 'Ayuda', answer: 'Respuesta' };
  const rows = [
    { ...base, id: 'matching', customTags: ['VERANO', 'Campus A'] },
    { ...base, id: 'prefix', customTags: ['Verano Plus'] },
    { ...base, id: 'different-tag', tags: ['REVISAR'], customTags: ['Verano'] },
  ];
  assert.deepEqual(filterFaqs(rows, {
    query: '', scope: 'GENERAL', status: 'all', language: 'all', tag: 'URGENTE', customTag: 'verano',
  }).map(faq => faq.id), ['matching']);
});

test('only unanswered records appear in the pending list', () => {
  const rows = [
    { id: 'published', status: 'PUBLISHED', answer: 'Published answer' },
    { id: 'draft', status: 'DRAFT', answer: null },
    { id: 'archived', status: 'ARCHIVED', answer: null },
    { id: 'legacy', status: null, answer: null },
    { id: 'pending', status: 'UNANSWERED', answer: null },
  ];
  const options = { query: '', scope: 'all', language: 'all' };
  assert.deepEqual(filterFaqs(rows, { ...options, status: 'all' }).map(faq => faq.id),
    ['published', 'draft', 'archived', 'legacy']);
  assert.deepEqual(filterFaqs(rows, { ...options, status: 'active' }).map(faq => faq.id),
    ['published', 'draft', 'legacy']);
  assert.deepEqual(unansweredFaqs(rows, 'recent').map(faq => faq.id), ['pending']);
});

test('pending question order handles secondary sorts, ties and missing tracking data', () => {
  const pending = { status: 'UNANSWERED' };
  const rows = Object.freeze([
    { ...pending, id: 'undated-b', preguntado: -5, ultima: 'invalid' },
    { ...pending, id: 'tied-b', preguntado: 3, ultima: '2026-01-15T12:00:00Z' },
    { ...pending, id: 'older-frequent', preguntado: 8, ultima: '2025-12-30T12:00:00Z' },
    { ...pending, id: 'missing-date', preguntado: 10, ultima: null },
    { ...pending, id: 'recent', preguntado: 1, ultima: '2026-01-20T12:00:00Z' },
    { ...pending, id: 'tied-a', preguntado: 3, ultima: '2026-01-15T13:00:00+01:00' },
    { ...pending, id: 'less-frequent', preguntado: 2, ultima: '2026-01-15T12:00:00Z' },
    { ...pending, id: 'older-tie', preguntado: 3, ultima: '2026-01-10T12:00:00Z' },
    { ...pending, id: 'undated-a' },
  ]);
  assert.deepEqual(unansweredFaqs(rows, 'recent').map(faq => faq.id), [
    'recent', 'tied-a', 'tied-b', 'less-frequent', 'older-tie', 'older-frequent',
    'missing-date', 'undated-a', 'undated-b',
  ]);
  assert.deepEqual(unansweredFaqs(rows, 'frequency').map(faq => faq.id), [
    'missing-date', 'older-frequent', 'tied-a', 'tied-b', 'older-tie',
    'less-frequent', 'recent', 'undated-a', 'undated-b',
  ]);
});

test('answering a pending FAQ publishes it and preserves existing editorial fields', () => {
  const faq = {
    id: 'pending', question: 'Where do I sign?', answer: null, status: 'UNANSWERED',
    language: 'EN', categoryId: 'original', variants: 'Where can I sign?',
    scopeTags: ['GENERAL', 'CAMPUS'], tags: ['FRECUENTE'], customTags: ['Campus A'],
    sourceUrl: 'https://example.com/guide', updatedByReference: 'Editorial team',
    revision: 3, lastSyncedAt: '2026-01-10T12:00:00Z',
    preguntado: 5, ultima: '2026-01-15T12:00:00Z',
  };
  const editor = { ...editorFromFaq(faq, 'ES'), question: ' Where can I sign the form? ',
    categoryId: 'forms', answer: ' Sign the last page. ' };
  const { publishedAt, ...fields } = faqEditorPayload(editor, faq);
  assert.equal(new Date(publishedAt).toISOString(), publishedAt);
  assert.deepEqual(fields, {
    question: 'Where can I sign the form?', answer: 'Sign the last page.',
    status: 'PUBLISHED', categoryId: 'forms', language: 'EN', variants: faq.variants,
    scopeTags: faq.scopeTags, tags: faq.tags, customTags: faq.customTags,
    sourceUrl: faq.sourceUrl, updatedByReference: faq.updatedByReference,
  });
  assert.throws(() => faqEditorPayload({ ...editor, answer: '  ' }, faq), /QUESTION_ANSWER_REQUIRED/);
  assert.deepEqual(faqEditorPayload(editor, { ...faq, publishedAt }), fields);
});

test('the FAQ manager connects both pending orders and initializes tracking on creation', () => {
  const manager = read('src/ui/faq-manager-page.tsx');
  const pending = read('src/ui/faq-unanswered-list.tsx');
  assert.match(manager, /tab === 'unanswered' \? <UnansweredFaqList/);
  assert.match(pending, /rows = useMemo\(\(\) => unansweredFaqs\(faqs, order\)/);
  assert.match(pending, /option value="recent"/);
  assert.match(pending, /option value="frequency"/);
  assert.match(pending, /new RestApiClient\(\)/);
  assert.doesNotMatch(pending, /runAs:/);
  assert.match(pending, /status: 'UNANSWERED' as const, preguntado: 1, ultima: new Date\(\).toISOString\(\)/);
  assert.match(pending, /api\.post\('\/rest\/supportFaqs', payload\)/);
});

test('pending mutation filter binds the exact record ID and current unanswered status', () => {
  const id = 'a7ded9e3-d3df-4e51-98ae-f6fdc63c4116';
  assert.equal(unansweredFaqFilter(id), `and(id[eq]:"${id}",status[eq]:"UNANSWERED")`);
  assert.throws(() => unansweredFaqFilter('invalid-id'), /FAQ_NOT_FOUND/);
});

test('pending replies and discards filter the collection mutation and check the returned record', () => {
  const pending = read('src/ui/faq-unanswered-list.tsx');
  const readPending = pending.match(/async function readPending\b[\s\S]+?\n  }/)?.[0] ?? '';
  assert.match(readPending, /faqFromRestResponse\(await api\.get\(path, .+, id\)/);
  assert.match(readPending, /if \(current.status !== 'UNANSWERED'\) \{[^}]*throw new Error\('FAQ_ALREADY_RESOLVED'\)/);

  const save = pending.match(/async function save\b[\s\S]+?\n  }/)?.[0] ?? '';
  assert.match(save, /const current = await readPending\(api, path, dialog.id\);/);
  assert.match(save, /await api\.patch[^\n]*\('\/rest\/supportFaqs',/);
  assert.match(save, /query: \{ filter: unansweredFaqFilter\(current.id\),/);
  assert.match(save, /updateSupportFaqs\?\.find\(row => row.id === current.id\)/);
  assert.match(save, /if \(!saved\) \{[^}]*throw new Error\('FAQ_UPDATE_NOT_CONFIRMED'\)/);

  const discard = pending.match(/async function discard\b[\s\S]+?\n  }/)?.[0] ?? '';
  assert.match(discard, /await api\.delete[^\n]*\('\/rest\/supportFaqs',/);
  let previous = -1;
  for (const step of [
    'const result = await openCommandConfirmationModal(',
    "if (result !== 'confirm') return;",
    'await api.delete',
    'query: { filter: unansweredFaqFilter(faq.id), soft_delete: true }',
    'response.data?.deleteSupportFaqs?.some(row => row.id === faq.id)',
    "throw new Error('FAQ_DELETE_NOT_CONFIRMED')",
    'onChange(faq.id, null);',
  ]) {
    const position = discard.indexOf(step);
    assert(position > previous, 'Expected discard step in order: ' + step);
    previous = position;
  }
});

test('FAQ manager remains an installed standalone page without app-owned sidebar entries', () => {
  const layout = read('src/page-layouts/faq-manager.page.ts');
  const admin = read('src/front-components/admin-center.tsx');
  assert(layout.includes("type: 'STANDALONE_PAGE'"));
  assert(layout.includes("type: 'FRONT_COMPONENT'"));
  assert(layout.includes('IDS.FRONT_FAQ_MANAGER'));
  assert.match(admin, /<FaqManagerEntry\s*\/>/);
  assert.match(admin, /plural:\s*'supportFaqs'/);
});

test('retired FAQ navigation UUIDs are reserved and never reused for another type', () => {
  const ids = read('src/constants/ids.ts');
  assert(ids.includes("MENU_FAQS: '0f7e43b6-8d2f-5bee-94b8-528ac0c88726'"));
  assert(ids.includes("MENU_FAQS_MANAGER: '84de8680-4e40-42b8-b3c7-7120b050cb54'"));
  assert(!ids.includes('MENU_FAQS_TABLE:'));
});

test('FAQ manager runs as current user, not as application', () => {
  const ui = read('src/ui/faq-manager-page.tsx');
  const rest = read('src/lib/rest-collections.ts');
  assert(ui.includes('new RestApiClient()'));
  assert(ui.includes("from '../lib/rest-collections.ts'"));
  assert(!ui.includes("runAs: 'application'"));
  assert(ui.includes('openCommandConfirmationModal'));
  assert(!ui.includes('window.localStorage'));
  assert(rest.includes('starting_after'));
  assert(rest.includes('endCursor'));
  assert(rest.includes('REST_TOO_MANY_RECORDS'));
});

test('FAQ editor preserves existing fields and uses safe archive state', () => {
  const ui = read('src/ui/faq-manager-page.tsx');
  const rest = read('src/lib/faq-manager.ts');
  for (const field of ['question','answer','categoryId','status','language','variants','scopeTags',
    'tags','customTags','sourceUrl','updatedByReference']) assert(rest.includes(field));
  for (const status of ['DRAFT','PUBLISHED','ARCHIVED']) assert(ui.includes(status));
  assert(ui.includes("faq.status === 'ARCHIVED' ? 'DRAFT' : 'ARCHIVED'"));
  assert(ui.includes("isPublished ? 'DRAFT' : 'PUBLISHED'"));
  assert.doesNotMatch(ui, /\b(?:api|new RestApiClient\(\))\.delete\(/);
  assert(rest.includes("faq.categoryId ?? ''"));
});

test('FAQ actions use an accessible toggle, icons and native side panel', () => {
  const ui = read('src/ui/faq-manager-page.tsx');
  for (const key of [
    'role="switch"',
    'aria-checked={isPublished}',
    "<span>{t('Enabled')}</span>",
    '<ActionIcon icon="edit" />',
    'SidePanelPages.ViewFrontComponent',
    "objectNameSingular: 'supportFaq'",
    'selectedRecordIds: recordId ? [recordId] : []',
    '<FaqEditorSidePanel',
    'await closeSidePanel()',
    "await api.post('/rest/supportFaqs', payload)",
  ]) assert(ui.includes(key), key);
  assert(!ui.includes('<dialog'));
  assert(!ui.includes('createPortal('));
});

test('active switch optimistically patches one FAQ without reloading the list',()=>{
  const ui=read('src/ui/faq-manager-page.tsx');
  assert(ui.includes('statusRequests.current.add(faq.id)'));
  assert(ui.includes('setFaqs(current => current.map(row => row.id === faq.id'));
  assert(ui.includes('setFaqs(current => current.map(row => row.id === faq.id ? faq : row))'));
  assert(ui.includes('busyIds.has(faq.id)'));
  assert(ui.includes("role=\"switch\""));
  assert(!ui.includes('setRefresh(value => value + 1)'));
  assert(!ui.includes('window.location.reload'));
});
