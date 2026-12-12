import assert from 'node:assert/strict';
import test from 'node:test';
import { IDS } from '../src/constants/ids.ts';
import {
  buildConversationFilter, loadConversationDetails, loadConversationPage, loadConversationView, loadConversationViews, normalizeConversationFilters,
  parseConversationView, saveConversationView,
} from '../src/lib/conversation-inbox.ts';
import {
  conversationViewLink, openConversationRecord, readConversationViewId, publishConversationViewLink,
} from '../src/lib/conversation-inbox-navigation.ts';

const viewId = '811d0d5e-d23c-4f25-95cf-fc545087b8d9';
const pageId = 'ed1f2cc5-aeda-46ae-825d-de0bfc614020';
const accountId = '189c6526-82f7-4f44-b825-a2e8022f20fe';

test('combina filtros de conversación y búsqueda de forma literal en el servidor', () => {
  const filter = buildConversationFilter({ channel: 'EMAIL', channelInstanceId: accountId, status: 'IN_PROGRESS', search: '  A_B%  ' });
  assert.match(filter, /^and\(channel\[eq\]:"EMAIL",status\[eq\]:"IN_PROGRESS",channelInstanceId\[eq\]:/);
  assert.ok(filter.includes('subject[ilike]:"%A\\_B\\%%"'));
  assert.ok(filter.includes('originEmail[ilike]'));
  assert.equal(buildConversationFilter({ sort: 'oldest' }), undefined);
});

test('las comillas en asuntos y nombres se mantienen dentro de valores de búsqueda REST', () => {
  const quoted = buildConversationFilter({ search: 'Cambio de "envío, mañana"' });
  assert.ok(quoted.includes(`subject[ilike]:'%Cambio de "envío, mañana"%'`));
  const mixed = buildConversationFilter({ search: `Pedido de "O'Connor"` });
  assert.match(mixed, /^and\(or\(subject\[ilike\]:"%Pedido de%"/);
  assert.ok(mixed.includes('subject[ilike]:"%Connor%"'));
});

test('normaliza únicamente opciones admitidas y descarta identificadores de filtros inválidos', () => {
  assert.deepEqual(normalizeConversationFilters({
    channel: 'EMAIL', status: '__proto__', caseTypeId: accountId, categoryId: 'invalid', sort: 'unknown', search: '  factura  ',
  }), { channel: 'EMAIL', caseTypeId: accountId, sort: 'recent', search: 'factura' });
});

test('pagina resultados con cursor de Twenty, selección de campos y orden estable', async () => {
  const input = { status: 'NEW', sort: 'oldest' };
  const client = { get: async (path, options) => {
    assert.equal(path, '/rest/supportCases');
    assert.equal(options.query.limit, 20);
    assert.equal(options.query.starting_after, 'cursor-1');
    assert.equal(options.query.order_by, 'lastMessageAt[AscNullsLast],id[AscNullsLast]');
    assert.equal(options.query.filter, 'status[eq]:"NEW"');
    assert.ok(options.query.fields.includes('caseType'));
    return { totalCount: 23, data: { supportCases: [{ id: viewId }] }, pageInfo: { hasNextPage: true, endCursor: 'cursor-2' } };
  } };
  assert.deepEqual(await loadConversationPage(client, input, 'cursor-1'), { rows: [{ id: viewId }], totalCount: 23, nextCursor: 'cursor-2' });
});

test('rechaza una página incompleta que anuncia más registros sin cursor', async () => {
  const client = { get: async () => ({ data: { supportCases: [] }, pageInfo: { hasNextPage: true } }) };
  await assert.rejects(loadConversationPage(client, {}), /CURSOR/);
});

test('una etiqueta multiselección predefinida usa una sola página del servidor y el cursor nativo', async () => {
  let calls = 0;
  const api = { async get(_, { query }) {
    calls++;
    assert.equal(query.limit, 20);
    assert.equal(query.filter, 'tags[containsAny]:[VIP]');
    assert.equal(query.starting_after, 'prev');
    return { data: { supportCases: [{ id: 'hit', tags: ['VIP'] }] }, totalCount: 48, pageInfo: { hasNextPage: true, endCursor: 'next' } };
  } };
  const page = await loadConversationPage(api, { tag: 'VIP' }, 'prev');
  assert.equal(page.nextCursor, 'next');
  assert.equal(page.totalCount, 48);
  assert.equal(calls, 1);
  assert.equal(buildConversationFilter({ tag: 'Otros],status[eq]:NEW' }), undefined);
});

test('filtra etiquetas de array en páginas de origen distintas, con coincidencia de elemento', async () => {
  const filters = { channel: 'EMAIL', tag: 'VIP', customTag: ' verano ' };
  const pages = {
    start: [{ id: 'wrong-prefix', tags: ['VIP'], customTags: ['Verano Plus'] }],
    next: [{ id: 'match', tags: ['VIP', 'URGENT'], customTags: ['VERANO', 'Campus'] }],
  };
  const calls = [];
  const api = { async get(path, { query }) {
    assert.equal(path, '/rest/supportCases');
    assert.equal(query.filter, 'and(channel[eq]:"EMAIL",tags[containsAny]:[VIP])');
    assert.match(query.fields, /tags,customTags/);
    const cursor = query.starting_after ?? 'start';
    calls.push(cursor);
    return { data: { supportCases: pages[cursor] }, pageInfo: { hasNextPage: cursor === 'start', endCursor: 'next' } };
  } };
  const page = await loadConversationPage(api, filters);
  assert.deepEqual(page.rows.map(row => row.id), ['match']);
  assert.equal(page.nextCursor, null);
  assert.deepEqual(calls, ['start', 'next']);
  assert.deepEqual(normalizeConversationFilters(filters), { channel: 'EMAIL', sort: 'recent', tag: 'VIP', customTag: 'verano' });
});

test('continúa una página filtrada antes del primer registro de la página siguiente', async () => {
  const sourcePages = [Array.from({ length: 20 }, (_, index) => ({ id: String(index), customTags: ['Verano'] })),
    [{ id: 'next', customTags: ['Verano'] }]];
  const api = { async get(_, { query }) {
    const second = query.starting_after === 'source-page-2';
    return { data: { supportCases: sourcePages[second ? 1 : 0] }, pageInfo: { hasNextPage: !second, endCursor: 'source-page-2' } };
  } };
  const filters = { customTag: 'Verano' };
  const first = await loadConversationPage(api, filters);
  assert.equal(first.rows.length, 20);
  assert.ok(first.nextCursor);
  const second = await loadConversationPage(api, filters, first.nextCursor);
  assert.deepEqual(second.rows.map(row => row.id), ['next']);
  assert.equal(second.nextCursor, null);
});

test('abre la ficha nativa de una conversación en Twenty y rechaza un ID inválido', async () => {
  const calls = [];
  const navigate = async (...args) => { calls.push(args); };
  await openConversationRecord(viewId, navigate);
  await assert.rejects(openConversationRecord('../settings', navigate), /CONVERSATION_ID_INVALID/);
  assert.deepEqual(calls, [['/object/:objectNameSingular/:objectRecordId', {
    objectNameSingular: 'supportCase', objectRecordId: viewId,
  }, undefined, { surface: 'main' }]]);
});

test('un filtro poco frecuente ofrece continuar aunque las primeras páginas no coincidan', async () => {
  const calls = [];
  const api = { async get(_, { query }) {
    const index = Number(query.starting_after ?? 0);
    calls.push(index);
    const supportCases = Array.from({ length: Math.min(query.limit, 241 - index) }, (_, n) =>
      ({ id: String(index + n), customTags: index + n === 240 ? ['Encontrada'] : [] }));
    return { data: { supportCases }, pageInfo: { hasNextPage: index + query.limit < 241, endCursor: String(index + query.limit) } };
  } };
  const filter = { customTag: 'Encontrada' };
  const first = await loadConversationPage(api, filter);
  assert.deepEqual(first.rows, []);
  assert.equal(first.totalCount, null);
  assert.ok(first.nextCursor);
  assert.deepEqual(calls, [0, 60, 120, 180]);
  const next = await loadConversationPage(api, filter, first.nextCursor);
  assert.deepEqual(next.rows.map(row => row.id), ['240']);
  assert.equal(next.nextCursor, null);
});

test('retoma el lote de 60 en cualquier posición sin perder ni repetir coincidencias', async () => {
  const records = Array.from({ length: 135 }, (_, id) => ({ id, customTags: id % 4 === 1 ? [] : ['Abril'] }));
  const api = { async get(_, { query }) {
    const start = Number(query.starting_after ?? 0);
    const end = start + query.limit;
    return { data: { supportCases: records.slice(start, end) }, pageInfo: { hasNextPage: end < records.length, endCursor: String(end) } };
  } };
  let cursor;
  const matches = [];
  do {
    const page = await loadConversationPage(api, { customTag: 'abril' }, cursor);
    assert.ok(page.rows.length <= 20);
    matches.push(...page.rows);
    cursor = page.nextCursor;
    assert.ok(matches.length <= records.length);
  } while (cursor);
  assert.deepEqual(matches, records.filter(record => record.customTags.length));
});

test('cambiar de filtro detiene el recorrido aunque el transporte entregue una respuesta tardía', async () => {
  const controller = new AbortController();
  let calls = 0;
  const api = { async get(_, { signal }) {
    calls++;
    assert.equal(signal, controller.signal);
    controller.abort();
    return { data: { supportCases: [] }, pageInfo: { hasNextPage: true, endCursor: 'next' } };
  } };
  await assert.rejects(loadConversationPage(api, { customTag: 'abril' }, undefined, controller.signal), { name: 'AbortError' });
  assert.equal(calls, 1);
});

test('la vista enlazada carga por UUID, comprueba el identificador y respeta las denegaciones', async () => {
  const row = { id: viewId, viewName: 'Correo', configJson: '{"version":1,"filters":{"channel":"EMAIL"}}' };
  const client = { async get(path, { query }) {
    assert.equal(path, '/rest/supportConversationViews/' + viewId);
    assert.deepEqual(query, { fields: 'id,viewName,configJson', depth: 0 });
    return { data: { supportConversationView: row } };
  } };
  assert.equal((await loadConversationView(client, viewId)).filters.channel, 'EMAIL');
  row.id = pageId;
  assert.equal(await loadConversationView(client, viewId), null);
  await assert.rejects(loadConversationView(client, '../settings'), /ID_INVALID/);
  await assert.rejects(loadConversationView({ async get() { throw { status: 403 }; } }, viewId), { status: 403 });
});

test('si falla el catálogo, el selector conserva la vista ya autorizada por su enlace', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/ui/conversation-inbox-page.tsx', import.meta.url), 'utf8');
  assert.match(source, /setViews\(previous => previous \?\? \(initialView \? \[initialView\] : \[\]\)\);\s*setViewsError\(true\)/);
});

test('el caso combina resumen y destinatario sin pedir grabaciones ajenas ni reintentar un 403', async () => {
  const fields = [];
  const client = { async get(_, { query }) {
    assert.equal(query.depth, 0);
    fields.push(query.fields);
    return { data: { supportCase: { id: viewId, subject: 'Ayuda', summary: 'Resumen' } } };
  } };
  for (const context of ['none', 'summary', 'phone']) await loadConversationDetails(client, viewId, context);
  assert.equal(fields.length, 3);
  assert.ok(fields.every(value => value.includes('externalIdentity')));
  assert.doesNotMatch(fields[0], /summary|recording|transcription/);
  assert.match(fields[1], /summary/);
  assert.doesNotMatch(fields[1], /recording|transcription/);
  assert.match(fields[2], /summary,transcription,recording/);
  let calls = 0;
  const denied = { async get() { calls++; throw { status: 403 }; } };
  await assert.rejects(loadConversationDetails(denied, viewId, 'summary'), { status: 403 });
  assert.equal(calls, 1);
});

test('una proyección de caso rechazada deja a Twenty elegir los campos permitidos en el mismo contexto', async () => {
  const controller = new AbortController();
  const queries = [];
  const api = { async get(path, { query, signal }) {
    assert.equal(path, '/rest/supportCases/' + viewId);
    assert.equal(signal, controller.signal);
    queries.push(query);
    if (query.fields) throw { status: 400 };
    return { data: { supportCase: { id: viewId, summary: 'Resumen autorizado' } } };
  } };
  const details = await loadConversationDetails(api, viewId, 'summary', controller.signal);
  assert.equal(queries.length, 2);
  assert.deepEqual(queries[1], { depth: 0 });
  assert.deepEqual(details, { id: viewId, summary: 'Resumen autorizado' });
});

test('salir de la bandeja cancela la paginación del catálogo de vistas', async () => {
  const controller = new AbortController();
  let calls = 0;
  const api = { async get(_, { signal }) {
    calls++;
    assert.equal(signal, controller.signal);
    controller.abort();
    return { data: { supportConversationViews: [] }, pageInfo: { hasNextPage: true, endCursor: 'next' } };
  } };
  await assert.rejects(loadConversationViews(api, controller.signal), { name: 'AbortError' });
  assert.equal(calls, 1);
});

test('la ficha nativa abre el hilo y muestra las etiquetas propias', async () => {
  const { readFileSync } = await import('node:fs');
  const source = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  assert.match(source('src/page-layouts/support-case-record.page.ts'), /LAYOUT_SUPPORT_CASE_TAB_THREAD[^\n]*position:0/);
  assert.match(source('src/page-layouts/support-case-record.page.ts'), /fieldMetadataId:IDS.CASE_CUSTOM_TAGS/);
});

test('el upgrade admite columnas de etiquetas gestionadas por el workspace en las vistas nativas existentes', async () => {
  const legacyViews = [
    ['case-all', [IDS.CASE_CUSTOM_TAGS]],
    ['case-email', [IDS.CASE_TAGS, IDS.CASE_CUSTOM_TAGS]],
    ['case-whatsapp', [IDS.CASE_TAGS, IDS.CASE_CUSTOM_TAGS]],
    ['case-human', [IDS.CASE_TAGS, IDS.CASE_CUSTOM_TAGS]],
    ['cases-technical-errors', [IDS.CASE_TAGS, IDS.CASE_CUSTOM_TAGS]],
    ['faqs-published', [IDS.FAQ_TAGS, IDS.FAQ_CUSTOM_TAGS]],
  ];
  for (const [name, workspaceFields] of legacyViews) {
    const { default: view } = await import(`../src/views/${name}.view.ts`);
    assert.equal(view.success, true, name);
    const conflicts = view.config.fields.filter(field => workspaceFields.includes(field.fieldMetadataUniversalIdentifier));
    assert.deepEqual(conflicts.map(field => field.fieldMetadataUniversalIdentifier), [], name);
  }
});

test('las vistas versionadas eliminan configuraciones inválidas y mantienen su identificador al editar', async () => {
  const valid = { id: viewId, viewName: '  Correo  ', configJson: '{"version":1,"filters":{"channel":"EMAIL"}}' };
  assert.deepEqual(parseConversationView(valid), { id: viewId, name: 'Correo', filters: { channel: 'EMAIL', sort: 'recent' } });
  assert.equal(parseConversationView({ ...valid, configJson: '{"version":2}' }), null);
  assert.equal(parseConversationView({ ...valid, id: 'broken' }), null);
  const client = { patch: async (path, payload) => {
    assert.equal(path, '/rest/supportConversationViews/' + viewId);
    assert.equal(payload.viewName, 'Pendientes');
    assert.deepEqual(JSON.parse(payload.configJson), { version: 1, filters: { status: 'HUMAN_REQUIRED', sort: 'recent' } });
  } };
  assert.equal((await saveConversationView(client, ' Pendientes ', { status: 'HUMAN_REQUIRED' }, viewId)).id, viewId);
});

test('las rutas de vistas usan únicamente UUID de una página operativa del workspace', () => {
  const path = '/page/' + pageId;
  assert.equal(conversationViewLink(path, viewId), `${path}?omniView=${viewId}`);
  assert.equal(conversationViewLink('/settings/applications/' + pageId, viewId), null);
  assert.equal(conversationViewLink('https://example.com/page/' + pageId, viewId), null);
  assert.equal(readConversationViewId('?omniView=' + viewId), viewId);
  assert.equal(readConversationViewId(`?omniView=${viewId}&omniView=${accountId}`), null);
});

test('publica un acceso compartido de una vista y reutiliza el mismo enlace tras un reintento', async () => {
  const path = '/page/' + pageId;
  const link = `${path}?omniView=${viewId}`;
  const view = { id: viewId, name: 'Correo', filters: {} };
  const items = [];
  const client = {
    query: async () => ({ navigationMenuItems: items, currentWorkspace: { workspaceCustomApplicationId: accountId } }),
    mutation: async ({ createNavigationMenuItem }) => {
      assert.deepEqual(createNavigationMenuItem.__args.input, {
        name: 'Correo', link, icon: 'IconInbox', type: 'LINK', position: 0, userWorkspaceId: null,
      });
      const item = { id: viewId, link, folderId: null, userWorkspaceId: null, applicationId: accountId, type: 'LINK' };
      items.push(item);
      return { createNavigationMenuItem: item };
    },
  };
  assert.equal(await publishConversationViewLink(path, view, client), 'created');
  assert.equal(await publishConversationViewLink(path, view, client), 'existing');
});
