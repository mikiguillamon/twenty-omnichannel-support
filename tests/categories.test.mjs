import test from 'node:test';
import assert from 'node:assert/strict';
import { categoryIds, categoryFields, findCategory, resolveCategories } from '../src/lib/categories.ts';
import { categoryRequest } from '../src/lib/category-api.ts';
import { loadConversationPage } from '../src/lib/conversation-inbox.ts';
import { filterFaqs } from '../src/lib/faq-manager.ts';
import { parseFaqSearchRequest, searchFaqs } from '../src/lib/faq-search.ts';

const primary = '11111111-1111-4111-8111-111111111111';
const secondary = '22222222-2222-4222-8222-222222222222';
const id = '33333333-3333-4333-8333-333333333333';
const initial = { id: primary, name: 'Atención al cliente', code: 'SUPPORT' };
const extra = { id: secondary, name: 'Envíos', code: 'ENVIOS' };

test('category links keep old records readable, allow promotion and reject ambiguous or inactive names', async () => {
  assert.deepEqual(categoryIds({ categoryId: primary }), [primary]);
  assert.deepEqual(categoryFields([secondary, primary, secondary]), {
    categoryId: secondary,
    additionalCategoryIds: [primary],
  });
  assert.equal(findCategory([initial], ' ATENCION   al Cliente '), initial);
  assert.equal(findCategory([initial], 'support'), initial);
  assert.throws(() => findCategory([initial, { ...extra, name: initial.name }], initial.name), /AMBIGUOUS/);
  await assert.rejects(resolveCategories({}, [{ ...initial, enabled: false }], ['support']), /DISABLED/);
  await assert.rejects(resolveCategories({}, [], [secondary]), /UNKNOWN/);
  assert.deepEqual(await resolveCategories({}, [], [primary], [primary]), [primary]);
  assert.throws(() => categoryFields(Array.from({ length: 31 }, (_, i) => String(i))), /TOO_MANY/);
});

test('a concurrent create only succeeds on a confirmed re-read', async () => {
  const store = {
    createCategory: async (data) => {
      assert.equal(data.code, 'ENVIOS');
      throw Error('conflict');
    },
    listCategories: async () => [extra],
  };
  assert.deepEqual(await resolveCategories(store, [], ['Envíos', 'envios']), [secondary]);
  await assert.rejects(
    resolveCategories({ ...store, listCategories: async () => [] }, [], ['Envíos']),
    /conflict/,
  );
});

for (const [resource, singular] of [
  ['faq', 'supportFaq'],
  ['case', 'supportCase'],
]) {
  test(
    resource + ' API lists, resolves, adds, gets, filters and replaces without rewriting the legacy principal',
    async () => {
      const catalog = [initial],
        row = { id, categoryId: primary };
      const path = '/rest/' + singular + 's';
      const api = {
        get: async (url) => {
          if (url === '/rest/supportCategories') return { data: { supportCategories: [...catalog] } };
          if (url === path) return { data: { [singular + 's']: [row, { id: 'other', categoryId: primary }] } };
          assert.equal(url, path + '/' + id);
          return { data: { [singular]: row } };
        },
        post: async (url, data) => {
          assert.equal(url, '/rest/supportCategories');
          catalog.push({ ...data, id: secondary });
          return { data: { createSupportCategory: { id: secondary } } };
        },
        patch: async (url, data) => {
          assert.equal(url, path + '/' + id);
          Object.assign(row, data);
          return { data: { [singular]: { id } } };
        },
      };
      const call = (action, categories) => categoryRequest(api, { action, resource, recordId: id, categories });
      assert.deepEqual((await call('get')).categories, [initial]);
      assert.deepEqual((await call('add', ['Envíos', 'SUPPORT'])).categories, catalog);
      assert.deepEqual(categoryIds(row), [primary, secondary]);
      assert.equal((await call('resolve', 'envios')).categoryId, secondary);
      assert.equal((await call('list')).categories.length, 2);
      assert.deepEqual((await call('filter', ['Envíos'])).records, [{ id, categories: catalog }]);
      assert.deepEqual((await call('filter', 'No existe')).records, []);
      await assert.rejects(call('set', undefined));
      await call('set', [secondary, primary]);
      assert.deepEqual(categoryIds(row), [secondary, primary]);
      await call('set', []);
      assert.deepEqual(categoryIds(row), []);
      assert.equal(catalog.length, 2);
    },
  );
}

test('secondary category filters work across inbox pages, manager and scoped FAQ search', async () => {
  const base = {
    id,
    categoryId: primary,
    question: '¿Dónde está mi pedido?',
    answer: 'Aquí',
    status: 'PUBLISHED',
    scopeTags: ['GENERAL'],
  };
  const match = { ...base, id: 'second', additionalCategoryIds: [secondary] };
  const api = {
    get: async (_, { query }) => {
      assert.doesNotMatch(query.filter ?? '', /categoryId/);
      const next = !!query.starting_after;
      return {
        data: { supportCases: next ? [match] : [base] },
        pageInfo: { hasNextPage: !next, endCursor: 'next' },
      };
    },
  };
  assert.deepEqual((await loadConversationPage(api, { categoryId: secondary })).rows, [match]);
  assert.deepEqual(
    filterFaqs([base, match], { category: secondary, status: 'all', language: 'all', scope: 'all', query: '' }),
    [match],
  );
  const request = parseFaqSearchRequest({ query: base.question, categoryIds: [secondary] });
  const result = await searchFaqs(request, {
    searchCandidates: async () => ({
      records: [base, match, { ...match, id: 'private', scopeTags: ['PRIVATE'] }],
      nextCursor: null,
    }),
  });
  assert.deepEqual(
    result.results.map((r) => r.id),
    ['second'],
  );
  assert.throws(() => parseFaqSearchRequest({ query: 'Pregunta', categoryIds: ['xyz'] }));
});
