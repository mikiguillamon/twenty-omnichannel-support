import { t } from 'twenty-sdk/front-component';
import { isRecordUuid } from './conversation-inbox.ts';
import { categoryIds, type Category } from './categories.ts';
import { hasTag, stringTags } from './tag-values.ts';

export type FaqStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type FaqLanguage = 'ES' | 'CA' | 'EN';

export type SupportFaq = {
  id: string;
  question: string | null;
  answer: string | null;
  variants?: string | null;
  language?: FaqLanguage | null;
  status?: FaqStatus | 'UNANSWERED' | null;
  preguntado?: number | null;
  ultima?: string | null;
  categoryId?: string | null;
  additionalCategoryIds?: string[] | null;
  scopeTags?: string[] | null;
  tags?: string[] | null;
  customTags?: string[] | null;
  sourceUrl?: string | null;
  updatedByReference?: string | null;
  revision?: number | null;
  publishedAt?: string | null;
  lastSyncedAt?: string | null;
};

export type SupportFaqCategory = Category;

export type FaqEditor = {
  question: string;
  answer: string;
  categoryId: string;
  language: FaqLanguage;
  status: FaqStatus;
  variants: string;
  scopeTags: string;
  tags: string[];
  customTags: string;
  sourceUrl: string;
  updatedByReference: string;
};

export const FAQ_FIELDS = [
  'id', 'question', 'answer', 'category', 'additionalCategoryIds', 'status', 'language', 'scopeTags',
  'variants', 'tags', 'customTags', 'sourceUrl', 'updatedByReference',
  'revision', 'publishedAt', 'lastSyncedAt', 'preguntado', 'ultima',
].join(',');

export function normalizeFaqText(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
    .replace(/\s+/g, ' ').trim();
}

export function filterFaqs(
  faqs: SupportFaq[],
  options: { query: string; status: string; language: string; scope: string; tag?: string; customTag?: string; category?: string },
): SupportFaq[] {
  const query = normalizeFaqText(options.query);
  return faqs.filter(faq => {
    if(options.category==='none'&&categoryIds(faq).length)return false;
    if(options.category&&options.category!=='all'&&options.category!=='none'&&!categoryIds(faq).includes(options.category))return false;
    if (faq.status === 'UNANSWERED') return false;
    if (options.status === 'active' && faq.status === 'ARCHIVED') return false;
    if (options.status !== 'active' && options.status !== 'all' && faq.status !== options.status) return false;
    if (options.language !== 'all' && faq.language !== options.language) return false;
    if (options.scope === 'none' && (faq.scopeTags?.length ?? 0) !== 0) return false;
    if (options.scope !== 'all' && options.scope !== 'none' &&
      !faq.scopeTags?.some(value => normalizeFaqText(value) === normalizeFaqText(options.scope))) return false;
    if (options.tag && !hasTag(faq.tags, options.tag)) return false;
    if (options.customTag && !hasTag(faq.customTags, options.customTag)) return false;
    if (!query) return true;
    return normalizeFaqText([
      faq.question ?? '', faq.answer ?? '', faq.variants ?? '',
      ...stringTags(faq.scopeTags), ...stringTags(faq.tags), ...stringTags(faq.customTags),
    ].join(' ')).includes(query);
  });
}

export function parseFaqList(value: string, maxItems = 30): string[] {
  const items: string[] = [];
  const seen = new Set<string>();
  for (const candidate of value.split(/[,\n]/)) {
    const item = candidate.trim();
    if (!item) continue;
    if (item.length > 64 || /[\u0000-\u001f]/.test(item)) throw new Error('INVALID_FAQ_TAG');
    const key = normalizeFaqText(item);
    if (!seen.has(key)) { items.push(item); seen.add(key); }
    if (items.length > maxItems) throw new Error('TOO_MANY_FAQ_TAGS');
  }
  return items;
}

export function faqLanguageForLocale(locale: string): FaqLanguage {
  const language = locale.split('-')[0];
  return language === 'ca' ? 'CA' : language === 'es' ? 'ES' : 'EN';
}

export function blankFaqEditor(language: FaqLanguage = 'CA'): FaqEditor {
  return {
    question: '', answer: '', categoryId: '', language, status: 'DRAFT',
    variants: '', scopeTags: 'GENERAL', tags: [], customTags: '',
    sourceUrl: '', updatedByReference: '',
  };
}

export function editorFromFaq(faq: SupportFaq, language: FaqLanguage = 'CA'): FaqEditor {
  return {
    question: faq.question ?? '', answer: faq.answer ?? '',
    categoryId: faq.categoryId ?? '', language: faq.language ?? language,
    status: faq.status === 'UNANSWERED' ? 'PUBLISHED' : faq.status ?? 'DRAFT', variants: faq.variants ?? '',
    scopeTags: (faq.scopeTags ?? []).join('\n'), tags: faq.tags ?? [],
    customTags: (faq.customTags ?? []).join('\n'),
    sourceUrl: faq.sourceUrl ?? '', updatedByReference: faq.updatedByReference ?? '',
  };
}

export function faqEditorPayload(editor: Omit<FaqEditor, 'status'> & { status: FaqStatus | 'UNANSWERED' }, previous?: SupportFaq): Record<string, unknown> {
  const question = editor.question.trim();
  const answer = editor.answer.trim();
  if (!question || (editor.status === 'UNANSWERED' ? !!answer : !answer)) throw new Error('QUESTION_ANSWER_REQUIRED');
  if (question.length > 2000 || answer.length > 25000 || editor.variants.length > 12000)
    throw new Error('FAQ_TOO_LONG');
  if (!['DRAFT', 'PUBLISHED', 'ARCHIVED', 'UNANSWERED'].includes(editor.status) ||
      !['ES', 'CA', 'EN'].includes(editor.language)) throw new Error('FAQ_INVALID_SELECTION');
  const scopes = parseFaqList(editor.scopeTags);
  const customTags = parseFaqList(editor.customTags);
  const sourceUrl = editor.sourceUrl.trim();
  if (sourceUrl && (!/^https:\/\//i.test(sourceUrl) || sourceUrl.length > 2000))
    throw new Error('INVALID_FAQ_URL');
  const payload: Record<string, unknown> = {
    question, answer, categoryId: editor.categoryId || null, language: editor.language,
    status: editor.status, variants: editor.variants.trim(), scopeTags: scopes,
    tags: editor.tags, customTags, sourceUrl,
    updatedByReference: editor.updatedByReference.trim(),
  };
  if (editor.status === 'PUBLISHED' && !previous?.publishedAt)
    payload.publishedAt = new Date().toISOString();
  return payload;
}

export type UnansweredFaqOrder = 'recent' | 'frequency';

export function faqLastAskedTime(faq: SupportFaq): number {
  const time = faq.ultima ? Date.parse(faq.ultima) : NaN;
  return Number.isFinite(time) ? time : -Infinity;
}

export function faqAskedCount(faq: SupportFaq): number {
  return typeof faq.preguntado === 'number' && Number.isSafeInteger(faq.preguntado) && faq.preguntado > 0 ? faq.preguntado : 0;
}

export function unansweredFaqs(faqs: readonly SupportFaq[], order: UnansweredFaqOrder): SupportFaq[] {
  return faqs.filter(faq => faq.status === 'UNANSWERED').sort((first, second) => {
    const frequency = faqAskedCount(second) - faqAskedCount(first);
    const recency = faqLastAskedTime(second) - faqLastAskedTime(first);
    return (order === 'frequency' ? frequency || recency : recency || frequency) || first.id.localeCompare(second.id);
  });
}

export function groupFaqsByCategory(faqs:readonly SupportFaq[],labels:ReadonlyMap<string,string>, locale='en'){
  const groups=new Map<string,SupportFaq[]>();
  for(const faq of faqs){
    const id=faq.categoryId??'';
    const group=groups.get(id);
    if(group)group.push(faq);else groups.set(id,[faq]);
  }
  return [...groups].map(([id,rows])=>({id,name:id?(labels.get(id)||t('Category unavailable')):t('No category'),rows:rows.sort((a,b)=>(a.question||'').localeCompare(b.question||'',locale))}))
    .sort((a,b)=>a.name.localeCompare(b.name,locale)||a.id.localeCompare(b.id));
}

export function faqFromRestResponse(response: unknown, expectedId?: string): SupportFaq {
  const root = response && typeof response === 'object' ? response as Record<string, unknown> : {};
  const data = root.data && typeof root.data === 'object' ? root.data as Record<string, unknown> : root;
  const value = data.supportFaq ?? data.createSupportFaq ?? data.record ?? data;
  if (!value || typeof value !== 'object' || typeof (value as SupportFaq).id !== 'string' || (expectedId !== undefined && (value as SupportFaq).id !== expectedId)) {
    throw new Error('FAQ_NOT_FOUND');
  }
  return value as SupportFaq;
}

/** Update or remove only the selected record while it is still pending. */
export function unansweredFaqFilter(id: string): string {
  if (!isRecordUuid(id)) throw new Error('FAQ_NOT_FOUND');
  return 'and(id[eq]:' + JSON.stringify(id) + ',status[eq]:"UNANSWERED")';
}
