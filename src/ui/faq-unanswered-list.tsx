import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { t, openCommandConfirmationModal, useLocale } from 'twenty-sdk/front-component';
import {
  FAQ_FIELDS, blankFaqEditor, faqAskedCount, faqEditorPayload,
  faqFromRestResponse, faqLanguageForLocale, faqLastAskedTime, unansweredFaqFilter, unansweredFaqs,
  type SupportFaq, type SupportFaqCategory, type UnansweredFaqOrder,
} from '../lib/faq-manager.ts';
import { faqErrorMessage } from './faq-error-message.ts';

type Styles = {
  card: CSSProperties;
  field: CSSProperties;
  button: CSSProperties;
  primary: CSSProperties;
  fg: string;
  muted: string;
};

type Props = {
  faqs: SupportFaq[];
  categories: SupportFaqCategory[];
  loading: boolean;
  loadFailed: boolean;
  onBusyChange: (busy: boolean) => void;
  onChange: (id: string, faq: SupportFaq | null) => void;
  styles: Styles;
};

const PAGE_SIZE = 40;

export function UnansweredFaqList({ faqs, categories, loading, loadFailed, onBusyChange, onChange, styles }: Props) {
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
  const returnFocus = useRef<HTMLButtonElement | null>(null);
  const rows = useMemo(() => unansweredFaqs(faqs, order), [faqs, order]);

  function open(eventTarget: HTMLButtonElement, item: SupportFaq | 'new') {
    returnFocus.current = eventTarget;
    setError('');
    setDialog(item);
  }

  function close(removed = false) {
    setDialog(null);
    setError('');
    if (removed) sortControl.current?.focus?.();
    else returnFocus.current?.focus?.();
  }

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
      if (dialog === 'new') {
        const payload = {
          ...blankFaqEditor(faqLanguage),
          question: values.question.trim(), categoryId: values.categoryId || null,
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
      const { question, answer, categoryId, language, status, publishedAt } = faqEditorPayload(editor, current);
      const response = await api.patch<{ data?: { updateSupportFaqs?: SupportFaq[] } }>('/rest/supportFaqs',
        { question, answer, categoryId, language, status, ...(publishedAt ? { publishedAt } : {}) },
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
    <div style={{ ...styles.card, display: 'flex', alignItems: 'end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
      <label style={{ display: 'grid', gap: 5, fontSize: 13 }}>{t('Sort by')}<select ref={sortControl} style={styles.field} value={order}
          onChange={event => { setOrder(event.target.value as UnansweredFaqOrder); setLimit(PAGE_SIZE); }}>
          <option value="recent">{t('Last asked')}</option>
          <option value="frequency">{t('Times asked')}</option>
        </select>
      </label>
      <button type="button" style={styles.primary} disabled={loading || loadFailed || busy}
        onClick={event => open(event.currentTarget, 'new')}>{t('Add a pending question')}</button>
    </div>

    {loading && <p role="status" style={{ color: styles.muted }}>{t('Loading pending questions…')}</p>}
    {error && dialog === null && <p role="alert">{error}</p>}
    {!loading && !loadFailed && rows.length === 0 && <p style={styles.card}>{t('No pending questions.')}</p>}
    {!loading && !loadFailed && <div style={{ display: 'grid', gap: 8 }}>
      {rows.slice(0, limit).map(faq => {
        const count = faqAskedCount(faq);
        const date = faqLastAskedTime(faq);
        return <article key={faq.id} style={{ ...styles.card, display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ display: 'grid', justifyItems: 'center', minWidth: 52 }}>
            <strong style={{ fontSize: 20, fontVariantNumeric: 'tabular-nums' }}>{numberFormat.format(count)}</strong>
            <span style={{ fontSize: 12, color: styles.muted }}>{count === 1 ? t('time') : t('times')}</span>
          </div>
          <div style={{ flex: '1 1 200px', minWidth: 0, overflowWrap: 'anywhere' }}>
            <strong style={{ fontSize: 14 }}>{faq.question || t('Untitled question')}</strong>
            <div style={{ marginTop: 4, fontSize: 12, color: styles.muted }}>
              {Number.isFinite(date) ? <>{t('Last asked') + ' '}<time dateTime={faq.ultima ?? undefined}>{dateFormat.format(date)}</time></> : t('Unknown date')}
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button type="button" style={styles.primary} disabled={busy}
              onClick={event => open(event.currentTarget, faq)}>{t('Reply')}</button>
            <button type="button" style={styles.button} disabled={busy}
              onClick={() => void discard(faq)}>{t('Discard')}</button>
          </div>
        </article>;
      })}
      {rows.length > limit && <button type="button" style={{ ...styles.button, justifySelf: 'center' }}
        onClick={() => setLimit(current => current + PAGE_SIZE)}>{t('Show more questions')}</button>}
    </div>}

    {dialog !== null && <ResolutionDialog
      faq={dialog === 'new' ? null : dialog} categories={categories} saving={busy || loading}
      error={error} styles={styles} onSave={values => void save(values)} onClose={() => close()}
    />}
  </>;
}

type ResolutionValues = { question: string; answer: string; categoryId: string };

function ResolutionDialog({ faq, categories, saving, error, styles, onSave, onClose }: {
  faq: SupportFaq | null;
  categories: SupportFaqCategory[];
  saving: boolean;
  error: string;
  styles: Styles;
  onSave: (values: ResolutionValues) => void;
  onClose: () => void;
}) {
  const locale = useLocale();
  const titleId = useId();
  const descriptionId = useId();
  const categoryControl = useRef<HTMLSelectElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const submit = useRef<HTMLButtonElement>(null);
  const [categoryId, setCategoryId] = useState(faq?.categoryId ?? '');
  const [question, setQuestion] = useState(faq?.question ?? '');
  const [answer, setAnswer] = useState('');
  const canSave = !saving && Boolean(question.trim() && (!faq || answer.trim()));
  const availableCategories = categories.filter(category => category.enabled !== false || category.id === categoryId)
    .sort((first, second) => (first.name ?? '').localeCompare(second.name ?? '', locale));
  useEffect(() => { categoryControl.current?.focus?.(); }, []);

  return <div style={{
    position: 'fixed', inset: 0, zIndex: 100, display: 'grid', placeItems: 'center',
    overflowY: 'auto', padding: 18, background: 'rgba(0, 0, 0, 0.54)',
  }}>
    <section role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId}
      style={{ ...styles.card, width: '100%', maxWidth: 560, boxSizing: 'border-box', color: styles.fg, padding: 22 }}
      onKeyDown={event => {
        if (event.key === 'Escape' && !saving) {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
        if (event.key !== 'Tab') return;
        const last = canSave ? submit.current : cancel.current;
        if (event.shiftKey && event.target === categoryControl.current) {
          event.preventDefault();
          last?.focus?.();
        } else if (!event.shiftKey && event.target === last) {
          event.preventDefault();
          categoryControl.current?.focus?.();
        }
      }}>
      <h3 id={titleId} style={{ margin: 0, fontSize: 17 }}>{faq ? t('Answer question') : t('Add a pending question')}</h3>
      <p id={descriptionId} style={{ color: styles.muted, fontSize: 13, margin: '6px 0 16px' }}>
        {faq ? t('Adjust the question if needed and write the answer you want to publish.') : t('Save a question to answer later.')}
      </p>
      {error && <p role="alert">{error}</p>}
      <form style={{ display: 'grid', gap: 13 }} onSubmit={event => {
        event.preventDefault();
        if (canSave) onSave({ categoryId, question, answer });
      }}>
        <label style={{ display: 'grid', gap: 5, fontSize: 13 }}>{t('Category')}<select ref={categoryControl} value={categoryId} style={styles.field} onChange={event => setCategoryId(event.target.value)}>
            <option value="">{t('No category')}</option>
            {categoryId && !availableCategories.some(category => category.id === categoryId) &&
              <option value={categoryId}>{t('Category unavailable')}</option>}
            {availableCategories.map(category => <option key={category.id} value={category.id}>
              {category.name || category.code || t('Unnamed')}
            </option>)}
          </select>
        </label>
        <label style={{ display: 'grid', gap: 5, fontSize: 13 }}>{t('Question *')}<textarea required value={question} maxLength={2000} rows={3}
            style={{ ...styles.field, resize: 'vertical' }} onChange={event => setQuestion(event.target.value)} />
        </label>
        {faq && <label style={{ display: 'grid', gap: 5, fontSize: 13 }}>{t('Answer *')}<textarea required value={answer} maxLength={25000} rows={5}
            style={{ ...styles.field, resize: 'vertical' }} onChange={event => setAnswer(event.target.value)} />
        </label>}
        <div style={{ display: 'flex', justifyContent: 'end', flexWrap: 'wrap', gap: 8 }}>
          <button ref={cancel} type="button" aria-disabled={saving} style={styles.button} onClick={() => { if (!saving) onClose(); }}>{t('Cancel')}</button>
          <button ref={submit} type="submit" disabled={!canSave} style={styles.primary}>
            {saving ? t('Saving…') : faq ? t('Publish answer') : t('Save question')}
          </button>
        </div>
      </form>
    </section>
  </div>;
}
