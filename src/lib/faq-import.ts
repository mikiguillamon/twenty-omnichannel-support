import type { RestApiClient } from 'twenty-client-sdk/rest';
import {
  categoryFields,
  categoryNames,
  checkCategories,
  resolveCategories,
  restCategoryStore,
  type Category,
} from './categories.ts';
import {
  blankFaqEditor,
  faqEditorPayload,
  faqFromRestResponse,
  normalizeFaqText,
  type FaqLanguage,
  type SupportFaq,
} from './faq-manager.ts';
import { normalizeFaqScope, normalizeFaqScopes } from './faq-scopes.ts';
import type { SheetRow } from './faq-files.ts';

const aliases = {
  question: ['pregunta', 'question', 'faq', 'pregunta principal', 'consulta'],
  answer: ['respuesta', 'resposta', 'answer', 'reply', 'solución', 'solucio'],
  categories: ['categoria', 'categorias', 'categories', 'category', 'categoryname', 'categorycode'],
  scopes: ['alcance', 'alcances', 'ambit', 'ambits', 'scope', 'scopes', 'scopetags', 'abast', 'abasts'],
  language: ['idioma', 'language', 'llengua', 'lang'],
  variants: ['variantes', 'variants', 'sinonimos', 'otras preguntas'],
  customTags: ['etiquetas', 'etiquetes', 'tags', 'customtags', 'etiquetas personalizadas'],
  sourceUrl: ['url', 'fuente', 'font', 'source', 'sourceurl', 'enlace'],
  updatedByReference: ['revisado por', 'revisat per', 'reviewed by', 'updatedbyreference'],
};
export type ImportField = keyof typeof aliases;
export const importFields = Object.keys(aliases) as ImportField[];
export type ColumnMap = Record<ImportField, number>;
const key = (s: string) => normalizeFaqText(s).replace(/[ _-]/g, '');
export function guessColumns(headers: string[]): ColumnMap {
  return Object.fromEntries(
    importFields.map((field) => [field, headers.findIndex((h) => aliases[field].some((a) => key(a) === key(h)))]),
  ) as ColumnMap;
}

export type ImportDefaults = { language: FaqLanguage; categories: string; scopes: string; publish: boolean };
export type ImportPlan = {
  number: number;
  question: string;
  answer: string;
  categories: string[];
  scopes: string[];
  status: 'DRAFT' | 'PUBLISHED' | 'UNANSWERED' | 'INVALID' | 'DUPLICATE';
  error?: string;
  payload?: Record<string, unknown>;
};
const split = (s: string) =>
  s
    .split(/[,;|\n]/)
    .map((v) => v.trim())
    .filter(Boolean);
const identity = (q: string, lang: string, scopes: string[]) =>
  JSON.stringify([
    normalizeFaqText(q),
    lang,
    [
      ...new Set(
        scopes.map((scope) => {
          try {
            return normalizeFaqScope(scope);
          } catch {
            return scope;
          }
        }),
      ),
    ].sort(),
  ]);
function languageFor(value: string, fallback: FaqLanguage): FaqLanguage {
  if (!value) return fallback;
  const code = key(value.split(/[-_]/)[0]);
  if (['es', 'espanol', 'castellano', 'castella', 'spanish'].includes(code)) return 'ES';
  if (['ca', 'cat', 'catala', 'catalan'].includes(code)) return 'CA';
  if (['en', 'eng', 'english', 'ingles', 'angles'].includes(code)) return 'EN';
  throw Error('IMPORT_LANGUAGE');
}

export function planFaqImport(
  rows: SheetRow[],
  columns: ColumnMap,
  defaults: ImportDefaults,
  existing: SupportFaq[],
  catalog: Category[],
): ImportPlan[] {
  const checked = new Set<string>();
  const seen = new Set(
    existing.map((f) => identity(f.question ?? '', f.language ?? defaults.language, f.scopeTags ?? [])),
  );
  return rows.map(({ cells, number }) => {
    const read = (field: ImportField) => (cells[columns[field]] ?? '').trim();
    const question = read('question'),
      answer = read('answer');
    const base = { number, question, answer, categories: [] as string[], scopes: [] as string[] };
    try {
      if (!question) throw Error('IMPORT_QUESTION');
      const language = languageFor(read('language'), defaults.language);
      base.categories = categoryNames(split(read('categories') || defaults.categories));
      for (const name of base.categories) {
        if (!checked.has(name)) checkCategories(catalog, [name]);
        checked.add(name);
      }
      try {
        base.scopes = normalizeFaqScopes(split(columns.scopes < 0 ? defaults.scopes : read('scopes')));
      } catch {
        throw Error('IMPORT_SCOPES');
      }
      const status: 'UNANSWERED' | 'PUBLISHED' | 'DRAFT' = !answer
        ? 'UNANSWERED'
        : defaults.publish
          ? 'PUBLISHED'
          : 'DRAFT';
      const editor = {
        ...blankFaqEditor(language),
        question,
        answer,
        status,
        scopeTags: base.scopes.join('\n'),
        variants: read('variants'),
        customTags: split(read('customTags')).join('\n'),
        sourceUrl: read('sourceUrl'),
        updatedByReference: read('updatedByReference'),
      };
      const payload = faqEditorPayload(editor);
      const id = identity(question, language, base.scopes);
      if (seen.has(id)) return { ...base, status: 'DUPLICATE' };
      seen.add(id);
      return {
        ...base,
        status,
        payload: { ...payload, ...(!answer ? { preguntado: 1, ultima: new Date().toISOString() } : {}) },
      };
    } catch (reason) {
      return {
        ...base,
        status: 'INVALID',
        error: reason instanceof Error ? reason.message : 'INVALID_IMPORT_FILE',
      };
    }
  });
}

export async function importFaqRows(
  api: RestApiClient,
  plans: ImportPlan[],
  categories: Category[],
  progress: (row: ImportPlan, created: SupportFaq) => void,
  stopped: () => boolean,
) {
  const store = restCategoryStore(api);
  const resolved = new Map<string, string[]>();
  for (const plan of plans) {
    if (stopped()) break;
    if (!plan.payload) continue;
    const key = JSON.stringify(plan.categories);
    const ids = resolved.get(key) ?? (await resolveCategories(store, categories, plan.categories));
    resolved.set(key, ids);
    const data = { ...plan.payload, ...categoryFields(ids) };
    const row = faqFromRestResponse(await api.post('/rest/supportFaqs', data));
    progress(plan, { ...data, ...row });
  }
}
