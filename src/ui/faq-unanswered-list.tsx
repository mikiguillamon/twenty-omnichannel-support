import { CategoryPicker } from './category-picker.tsx';
import { categoryIds, categoryFields, resolveCategories, restCategoryStore, categoryLabel } from '../lib/categories.ts';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { t, openCommandConfirmationModal, useLocale } from 'twenty-sdk/front-component';
import {
  FAQ_FIELDS, blankFaqEditor, faqAskedCount, faqEditorPayload,
  faqFromRestResponse, faqLanguageForLocale, faqLastAskedTime, unansweredFaqFilter, unansweredFaqs,
  type SupportFaq, type SupportFaqCategory, type UnansweredFaqOrder,
} from '../lib/faq-manager.ts';
import { faqErrorMessage } from './faq-error-message.ts';

type Props = {
  faqs: SupportFaq[];
  categories: SupportFaqCategory[];
  onCategories: (rows:SupportFaqCategory[])=>void;
  loading: boolean;
  loadFailed: boolean;
  onBusyChange: (busy: boolean) => void;
  onChange: (id: string, faq: SupportFaq | null) => void;
};

const PAGE_SIZE = 40;

export function UnansweredFaqList({ faqs, categories, onCategories, loading, loadFailed, onBusyChange, onChange }: Props) {
  const locale = useLocale();
  const faqLanguage = faqLanguageForLocale(locale);
  const numberFormat = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const dateFormat = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }), [locale]);
  const [order, setOrder] = useState<UnansweredFaqOrder>('recent');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [dialog, setDialog] = useState<SupportFaq | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(false);
  const sortControl = useRef<HTMLSelectElement>(null);
  const returnFocus = useRef<HTMLButtonElement | HTMLSelectElement | null>(null);
  const categoryLabels=useMemo(()=>new Map(categories.map(item=>[item.id,categoryLabel(item)])),[categories]);
  const [category,setCategory]=useState('all');
  const rows = useMemo(() => unansweredFaqs(faqs, order).filter(row=>category==='all'||
    (category==='none'?!categoryIds(row).length:categoryIds(row).includes(category))), [faqs, order, category]);

  function open(eventTarget: HTMLButtonElement, item: SupportFaq | 'new') {
    returnFocus.current = eventTarget;
    setError('');
    setDialog(item);
  }

  function close(removed = false) {
    if (removed) returnFocus.current = sortControl.current;
    setDialog(null);
    setError('');
  }

  // The opener stays disabled until the save has finished.
  useEffect(() => {
    if (dialog !== null || busy) return;
    returnFocus.current?.focus?.();
    returnFocus.current = null;
  }, [dialog, busy]);

  async function mutate(work: () => Promise<void>) {
    if (request.current || loading) return;
    request.current = true;
    setBusy(true);
    onBusyChange(true);
    setError('');
    try {
      await work();
    } catch (reason) {
      setError(faqErrorMessage(reason));
    } finally {
      request.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  async function readPending(api: RestApiClient, path: string, id: string) {
    const current = faqFromRestResponse(await api.get(path, { query: { fields: FAQ_FIELDS, depth: 0 } }), id);
    if (current.status !== 'UNANSWERED') {
      onChange(id, current);
      throw new Error('FAQ_ALREADY_RESOLVED');
    }
    return current;
  }

  async function save(values: ResolutionValues) {
    if (dialog === null) return;
    await mutate(async () => {
      const api = new RestApiClient();
      const catalog=categories.slice();
      const resolve=async()=> {
        const ids=await resolveCategories(restCategoryStore(api),catalog,values.choices,dialog==='new'?[]:categoryIds(dialog));
        onCategories(catalog);
        return categoryFields(ids);
      };
      if (dialog === 'new') {
        const payload = {
          ...blankFaqEditor(faqLanguage),
          question: values.question.trim(), ...await resolve(),
          scopeTags: ['GENERAL'], customTags: [],
          status: 'UNANSWERED' as const, preguntado: 1, ultima: new Date().toISOString(),
        };
        const created = faqFromRestResponse(await api.post('/rest/supportFaqs', payload));
        onChange(created.id, { ...payload, ...created });
        close();
        return;
      }

      const path = '/rest/supportFaqs/' + encodeURIComponent(dialog.id);
      const current = await readPending(api, path, dialog.id);
      const editor = { ...blankFaqEditor(current.language ?? faqLanguage), ...values, status: 'PUBLISHED' as const };
      const { question, answer, language, status, publishedAt } = faqEditorPayload(editor, current);
      const response = await api.patch<{ data?: { updateSupportFaqs?: SupportFaq[] } }>('/rest/supportFaqs',
        { question, answer, ...await resolve(), language, status, ...(publishedAt ? { publishedAt } : {}) },
        { query: { filter: unansweredFaqFilter(current.id), fields: FAQ_FIELDS, depth: 0 } },
      );
      const saved = response.data?.updateSupportFaqs?.find(row => row.id === current.id);
      if (!saved) {
        await readPending(api, path, current.id);
        throw new Error('FAQ_UPDATE_NOT_CONFIRMED');
      }
      onChange(saved.id, saved);
      close(true);
    });
  }

  async function discard(faq: SupportFaq) {
    await mutate(async () => {
      const result = await openCommandConfirmationModal({
        title: t('Discard this question?'),
        subtitle: t('The question will be moved to the Twenty trash.'),
        confirmButtonText: t('Discard'),
        confirmButtonAccent: 'danger',
      });
      if (result !== 'confirm') return;
      const api = new RestApiClient();
      const response = await api.delete<{ data?: { deleteSupportFaqs?: { id: string }[] } }>('/rest/supportFaqs', {
        query: { filter: unansweredFaqFilter(faq.id), soft_delete: true },
      });
      if (!response.data?.deleteSupportFaqs?.some(row => row.id === faq.id)) {
        await readPending(api, '/rest/supportFaqs/' + encodeURIComponent(faq.id), faq.id);
        throw new Error('FAQ_DELETE_NOT_CONFIRMED');
      }
      onChange(faq.id, null);
      sortControl.current?.focus?.();
    });
  }

  return <>
    <div className="omni-faq__row" style={{ alignItems: 'end' }}>
      <label className="omni-faq__sort">{t('Category')}<select value={category} onChange={e=>{setCategory(e.target.value);setLimit(PAGE_SIZE);}}>
        <option value="all">{t('All categories')}</option><option value="none">{t('No category')}</option>
        {categories.map(c=><option key={c.id} value={c.id}>{categoryLabel(c)}</option>)}
      </select></label>
      <label className="omni-faq__sort">{t('Sort by')}<select ref={sortControl} value={order}
          onChange={event => { setOrder(event.target.value as UnansweredFaqOrder); setLimit(PAGE_SIZE); }}>
          <option value="recent">{t('Last asked')}</option>
          <option value="frequency">{t('Times asked')}</option>
        </select>
      </label>
      <button type="button" className="omni-faq__primary" disabled={loading || loadFailed || busy}
        onClick={event => open(event.currentTarget, 'new')}>{t('Add a pending question')}</button>
    </div>

    {loading && <p role="status">{t('Loading pending questions…')}</p>}
    {error && dialog === null && <p role="alert">{error}</p>}
    {!loading && !loadFailed && rows.length === 0 && <p className="omni-faq__panel">{t('No pending questions.')}</p>}
    {!loading && !loadFailed && rows.length > 0 && <div className="omni-faq__panel omni-faq__list omni-faq__pending">
      {rows.slice(0, limit).map(faq => {
        const count = faqAskedCount(faq);
        const date = faqLastAskedTime(faq);
        return <article key={faq.id}>
          <div className="omni-faq__count">
            <strong>{numberFormat.format(count)}</strong>
            <small>{count === 1 ? t('time') : t('times')}</small>
          </div>
          <div>
            <strong>{faq.question || t('Untitled question')}</strong>
            <p>{categoryIds(faq).map(id=>categoryLabels.get(id)||t('Category unavailable')).join(' · ')}</p>
            <p>
              {Number.isFinite(date) ? <>{t('Last asked') + ' '}<time dateTime={faq.ultima ?? undefined}>{dateFormat.format(date)}</time></> : t('Unknown date')}
            </p>
          </div>
          <div className="omni-faq__actions">
            <button type="button" className="omni-faq__reply" disabled={busy}
              onClick={event => open(event.currentTarget, faq)}>{t('Reply')}</button>
            <button type="button" disabled={busy}
              onClick={() => void discard(faq)}>{t('Discard')}</button>
          </div>
        </article>;
      })}
    </div>}
    {!loading && !loadFailed && rows.length > limit && <button type="button" style={{ alignSelf: 'center' }}
        onClick={() => setLimit(current => current + PAGE_SIZE)}>{t('Show more questions')}</button>}

    {dialog !== null && <ResolutionDialog
      faq={dialog === 'new' ? null : dialog} categories={categories} saving={busy || loading}
      error={error} onSave={values => void save(values)} onClose={() => close()}
    />}
  </>;
}

type ResolutionValues = { question: string; answer: string; choices: string[] };

function ResolutionDialog({ faq, categories, saving, error, onSave, onClose }: {
  faq: SupportFaq | null;
  categories: SupportFaqCategory[];
  saving: boolean;
  error: string;
  onSave: (values: ResolutionValues) => void;
  onClose: () => void;
}) {
  const locale = useLocale();
  const titleId = useId();
  const descriptionId = useId();
  const categoryControl = useRef<HTMLInputElement>(null);
  const [choices,setChoices]=useState(()=>categoryIds(faq??{}));
  const [question, setQuestion] = useState(faq?.question ?? '');
  const [answer, setAnswer] = useState('');
  const canSave = !saving && Boolean(question.trim() && (!faq || answer.trim()));
  useEffect(() => { categoryControl.current?.focus?.(); }, []);

  return <div className="omni-faq__overlay">
    <section className="omni-faq__panel" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId}
      onKeyDown={event => {
        if (event.key === 'Escape' && !saving) {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
        if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
        // WebKit can skip buttons when tabbing. Keep both actions in the modal's focus order.
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('input,button,textarea'))
          .filter(control=>!control.hasAttribute('disabled'));
        const index = controls.findIndex(control => control === event.target);
        if (index < 0) return;
        event.preventDefault();
        controls[(index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length]?.focus?.();
      }}>
      <h3 id={titleId}>{faq ? t('Answer question') : t('Add a pending question')}</h3>
      <p id={descriptionId}>
        {faq ? t('Adjust the question if needed and write the answer you want to publish.') : t('Save a question to answer later.')}
      </p>
      {error && <p role="alert">{error}</p>}
      <form className="omni-faq__form" onSubmit={event => {
        event.preventDefault();
        if (canSave) onSave({ choices, question, answer });
      }}>
        <CategoryPicker catalog={categories} values={choices} onChange={setChoices} inputRef={categoryControl} disabled={saving}/>
        <label>{t('Question *')}<textarea required value={question} maxLength={2000} rows={3}
            onChange={event => setQuestion(event.target.value)} />
        </label>
        {faq && <label>{t('Answer *')}<textarea required value={answer} maxLength={25000} rows={5}
            onChange={event => setAnswer(event.target.value)} />
        </label>}
        <div className="omni-faq__actions">
          <button type="button" aria-disabled={saving} onClick={() => { if (!saving) onClose(); }}>{t('Cancel')}</button>
          <button type="submit" disabled={!canSave} className="omni-faq__primary">
            {saving ? t('Saving…') : faq ? t('Publish answer') : t('Save question')}
          </button>
        </div>
      </form>
    </section>
  </div>;
}
