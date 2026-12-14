import type { RestApiClient } from 'twenty-client-sdk/rest';
import {
  categoryFields,
  categoryIds,
  categoryNames,
  findCategory,
  resolveCategories,
  restCategoryStore,
  type Categorized,
} from './categories.ts';
import { IngestError, isRecordId } from './ingestion/contract.ts';
import { readRestCollection } from './rest-collections.ts';

export function categoryFailure(error: unknown): never {
  if (
    error instanceof Error &&
    [
      'INVALID_CATEGORY',
      'TOO_MANY_CATEGORIES',
      'UNKNOWN_CATEGORY',
      'DISABLED_CATEGORY',
      'AMBIGUOUS_CATEGORY',
    ].includes(error.message)
  )
    throw new IngestError(error.message, 'Choose up to 30 available categories by name or unique ID.');
  throw error;
}

type Row = Categorized & { id: string };
const fields = 'id,category,additionalCategoryIds';

export async function categoryRequest(api: RestApiClient, raw: unknown) {
  const input = raw as Record<string, unknown>;
  const invalid = () =>
    new IngestError('INVALID_CATEGORY_REQUEST', 'Check action, resource, recordId and categories.');
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw invalid();
  const { action, resource, recordId, cursor } = input;
  if (!['list', 'resolve', 'get', 'add', 'set', 'filter'].includes(String(action)) || typeof action !== 'string')
    throw invalid();
  const singular = resource === 'faq' ? 'supportFaq' : resource === 'case' ? 'supportCase' : null;
  if (action !== 'list' && action !== 'resolve' && !singular) throw invalid();
  const plural = singular + 's';
  const store = restCategoryStore(api);
  const catalog = await store.listCategories();
  const describe = (ids: string[]) =>
    ids.map((id) => catalog.find((c) => c.id === id) ?? { id, unavailable: true });
  if (action === 'list') return { categories: catalog };
  const names = action === 'get' ? [] : categoryNames(input.categories);
  if (!names.length && action !== 'set' && action !== 'get') throw invalid();
  if (action === 'filter') {
    if (cursor != null && (typeof cursor !== 'string' || cursor.length > 4096)) throw invalid();
    const ids = names.map((name) => findCategory(catalog, name)?.id).filter(Boolean);
    if (!ids.length) return { records: [], nextCursor: null };
    const response = await api.get('/rest/' + plural, {
      query: {
        fields,
        depth: 0,
        limit: 60,
        order_by: 'id[AscNullsLast]',
        ...(cursor ? { starting_after: cursor } : {}),
      },
    });
    const page = readRestCollection<Row>(response, plural);
    return {
      records: page.records
        .filter((row) => categoryIds(row).some((id) => ids.includes(id)))
        .map((row) => ({ id: row.id, categories: describe(categoryIds(row)) })),
      nextCursor: page.nextCursor,
    };
  }
  if (action === 'resolve') {
    const ids = await resolveCategories(store, catalog, names);
    return { ...categoryFields(ids), categories: describe(ids) };
  }
  if (!singular || typeof recordId !== 'string' || !isRecordId(recordId)) throw invalid();
  const path = '/rest/' + plural + '/' + recordId;
  const row = (await api.get<{ data?: Record<string, Row> }>(path, { query: { fields, depth: 0 } })).data?.[
    singular
  ];
  if (!row || row.id !== recordId) throw new IngestError('RECORD_NOT_FOUND', 'Record unavailable.', 404);
  const existing = categoryIds(row);
  const ids = action === 'get' ? existing : await resolveCategories(store, catalog, names, existing);
  const patch = categoryFields(action === 'add' ? [...existing, ...ids] : ids);
  if (action !== 'get') {
    const response = await api.patch<{ data?: Record<string, Row> }>(path, patch);
    const key = 'update' + singular[0].toUpperCase() + singular.slice(1);
    if ((response.data?.[key] ?? response.data?.[singular])?.id !== recordId)
      throw Error('CATEGORY_NOT_CONFIRMED');
  }
  return { recordId, ...patch, categories: describe(categoryIds(patch)) };
}
