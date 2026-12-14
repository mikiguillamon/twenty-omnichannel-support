import type { RestApiClient } from 'twenty-client-sdk/rest';
import { fetchAllRestRecords } from './rest-collections.ts';

export type Category = { id: string; name?: string | null; code?: string | null; enabled?: boolean | null };
export type Categorized = { categoryId?: string | null; additionalCategoryIds?: string[] | null };
export const CATEGORY_LIMIT = 30;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function categoryIds(row: Categorized): string[] {
  const extra = Array.isArray(row.additionalCategoryIds) ? row.additionalCategoryIds : [];
  return [...new Set([row.categoryId, ...extra].filter((id): id is string => typeof id === 'string' && !!id))];
}

export function categoryFields(ids: string[]) {
  const [categoryId = null, ...additionalCategoryIds] = [...new Set(ids)];
  if (additionalCategoryIds.length >= CATEGORY_LIMIT) throw Error('TOO_MANY_CATEGORIES');
  return { categoryId, additionalCategoryIds };
}

export const categoryLabel = (category: Category) => category.name?.trim() || category.code?.trim() || category.id;
export const categoryKey = (name: string) =>
  name.trim().replace(/\s+/g, ' ').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function categoryNames(value: unknown): string[] {
  if (typeof value === 'string') value = [value];
  if (!Array.isArray(value) || value.length > CATEGORY_LIMIT) throw Error('INVALID_CATEGORY');
  const unique = new Map<string, string>();
  for (const raw of value) {
    if (typeof raw !== 'string' || /[\u0000-\u001f]/.test(raw) || raw.trim().length > 120 || !categoryKey(raw))
      throw Error('INVALID_CATEGORY');
    const key = categoryKey(raw);
    if (!unique.has(key)) unique.set(key, raw.trim().replace(/\s+/g, ' '));
  }
  return [...unique.values()];
}

// A deterministic code lets the existing unique index arbitrate racing creates.
// Punctuation is encoded so "R+D" and "R D" cannot silently share a category.
function codeFor(name: string) {
  const key = categoryKey(name);
  if (/^[a-z0-9]+( [a-z0-9]+)*$/.test(key)) return key.toUpperCase().replaceAll(' ', '_');
  let hash = 2166136261;
  for (const value of key) hash = Math.imul(hash ^ value.codePointAt(0)!, 16777619);
  return (
    'CAT_' +
    key
      .replace(/[^a-z0-9]+/g, '_')
      .toUpperCase()
      .slice(0, 100) +
    '_' +
    (hash >>> 0).toString(16)
  );
}

export function findCategory(catalog: Category[], name: string) {
  const byId = catalog.find((c) => c.id === name);
  if (byId) return byId;
  if (uuid.test(name)) throw Error('UNKNOWN_CATEGORY');
  const key = categoryKey(name);
  const matches = catalog.filter((c) => categoryKey(c.name ?? '') === key || categoryKey(c.code ?? '') === key);
  if (matches.length > 1) throw Error('AMBIGUOUS_CATEGORY');
  if (matches.length) return matches[0];
  const code = codeFor(name);
  const legacy = catalog.filter((c) => categoryKey(c.code ?? '') === categoryKey(code));
  if (legacy.length > 1 || (legacy.length && !/^[a-z0-9]+( [a-z0-9]+)*$/.test(key)))
    throw Error('AMBIGUOUS_CATEGORY');
  return legacy[0];
}

export type CategoryStore = {
  listCategories: () => Promise<Category[]>;
  createCategory: (data: { name: string; code: string; enabled: true }) => Promise<Category>;
};

export function restCategoryStore(api: RestApiClient): CategoryStore {
  return {
    listCategories: () => fetchAllRestRecords<Category>(api, 'supportCategories', 'id,name,code,enabled'),
    async createCategory(data) {
      const result = await api.post<{ data?: { createSupportCategory?: Category; supportCategory?: Category } }>(
        '/rest/supportCategories',
        data,
      );
      const row = result.data?.createSupportCategory ?? result.data?.supportCategory;
      if (!row?.id) throw Error('CATEGORY_NOT_CONFIRMED');
      return { ...data, ...row };
    },
  };
}

export function checkCategories(catalog: Category[], names: string[], retained: string[] = []) {
  return categoryNames(names).map((name) => {
    // An old link may be hidden by permissions or refer to an archived row.
    const found = retained.includes(name) ? { id: name } : findCategory(catalog, name);
    if (found?.enabled === false && !retained.includes(found.id)) throw Error('DISABLED_CATEGORY');
    return { name, found };
  });
}

// Keep one private catalog per operation, including all rows in a file import.
export async function resolveCategories(
  store: CategoryStore,
  catalog: Category[],
  names: string[],
  retained: string[] = [],
) {
  const ids = new Set<string>();
  for (const { name, found } of checkCategories(catalog, names, retained)) {
    let category: Category | undefined = found ?? findCategory(catalog, name);
    if (!category) {
      try {
        category = await store.createCategory({ name, code: codeFor(name), enabled: true });
      } catch (error) {
        // A parallel import may have committed the same name first. Only
        // accept a confirmed match and never change an existing category.
        category = findCategory(await store.listCategories(), name);
        if (!category) throw error;
      }
      catalog.push(category);
    }
    if (category.enabled === false && !retained.includes(category.id)) throw Error('DISABLED_CATEGORY');
    ids.add(category.id);
  }
  return [...ids];
}
