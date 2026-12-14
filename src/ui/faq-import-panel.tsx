import { useMemo, useRef, useState } from 'react';
import { t, useLocale } from 'twenty-sdk/front-component';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { faqLanguageForLocale, type SupportFaq } from '../lib/faq-manager.ts';
import { restCategoryStore, type Category } from '../lib/categories.ts';
import { readDelimited, readFaqFile, type FaqSheet } from '../lib/faq-files.ts';
import {
  guessColumns,
  importFields,
  importFaqRows,
  planFaqImport,
  type ImportDefaults,
  type ImportPlan,
} from '../lib/faq-import.ts';
import { fetchAllRestRecords } from '../lib/rest-collections.ts';
import { faqErrorMessage } from './faq-error-message.ts';

function reason(code: string) {
  switch (code) {
    case 'IMPORT_QUESTION':
      return t('Missing question');
    case 'IMPORT_LANGUAGE':
      return t('Use ES, CA or EN.');
    case 'IMPORT_SCOPES':
      return t('Check the scopes.');
    case 'IMPORT_LIMIT':
      return t('Use up to 1,000 data rows, 100 columns and 4 MB per file.');
    case 'IMPORT_FORMULA':
      return t('Check Excel errors or paste the calculated values.');
    case 'INVALID_IMPORT_FILE':
      return t('Check the file format or paste the cells from your spreadsheet.');
    default:
      return faqErrorMessage(new Error(code));
  }
}

export function FaqImportPanel({
  faqs,
  categories,
  onClose,
}: {
  faqs: SupportFaq[];
  categories: Category[];
  onClose: (changed: boolean, pending: boolean) => void;
}) {
  const locale = useLocale();
  const [source, setSource] = useState({ faqs, categories });
  const [book, setBook] = useState<FaqSheet[]>([]);
  const [filename, setFilename] = useState('');
  const [pasted, setPasted] = useState('');
  const [sheet, setSheet] = useState(0);
  const [headers, setHeaders] = useState(true);
  const [columns, setColumns] = useState(() => guessColumns([]));
  const [defaults, setDefaults] = useState<ImportDefaults>({
    language: faqLanguageForLocale(locale),
    categories: '',
    scopes: 'GENERAL',
    publish: false,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showIssues, setShowIssues] = useState(false);
  const [limit, setLimit] = useState(20);
  const [saved, setSaved] = useState(0);
  const [done, setDone] = useState(false);
  const request = useRef(false),
    stop = useRef(false);
  const labels = {
    question: t('Question'),
    answer: t('Answer'),
    categories: t('Categories'),
    scopes: t('Scopes'),
    language: t('Language'),
    variants: t('Question variants'),
    customTags: t('Custom tags'),
    sourceUrl: t('Reference URL'),
    updatedByReference: t('Reviewed by'),
  };
  function select(sheets: FaqSheet[], index: number, hasHeaders: boolean) {
    const first = sheets[index]?.rows[0];
    setSheet(index);
    setHeaders(hasHeaders);
    setColumns(guessColumns(hasHeaders ? (first?.cells ?? []) : []));
    setShowIssues(false);
    setLimit(20);
    setError('');
  }
  async function load(file?: File) {
    if (request.current) return;
    request.current = true;
    setBusy(true);
    setError('');
    setBook([]);
    try {
      const sheets = file ? await readFaqFile(file) : [readDelimited(pasted)];
      const index = sheets.findIndex((s) => s.rows.length);
      if (index === -1) throw Error('INVALID_IMPORT_FILE');
      setFilename(file?.name ?? t('Pasted cells'));
      setBook(sheets);
      select(sheets, index, true);
    } catch (e) {
      setError(reason(e instanceof Error && e.message.startsWith('IMPORT_') ? e.message : 'INVALID_IMPORT_FILE'));
    } finally {
      setBusy(false);
      request.current = false;
    }
  }
  const rows = book[sheet]?.rows;
  const titles = useMemo(
    () =>
      !rows
        ? []
        : Array.from(
            { length: Math.max(0, ...rows.map((row) => row.cells.length)) },
            (_, i) => i + 1 + ' · ' + (rows[0]?.cells[i] || '—').slice(0, 70),
          ),
    [rows],
  );
  const mapped = Object.values(columns).filter((i) => i >= 0);
  const repeated = new Set(mapped).size !== mapped.length;
  const plans = useMemo(
    () =>
      rows && columns.question >= 0 && !repeated
        ? planFaqImport(rows.slice(headers ? 1 : 0), columns, defaults, source.faqs, source.categories)
        : [],
    [rows, headers, columns, defaults, source, repeated],
  );
  const valid = plans.filter((item) => item.payload);
  const pending = valid.filter((item) => item.status === 'UNANSWERED').length;
  const issues = plans.length - valid.length;
  const preview = showIssues ? plans.filter((p) => !p.payload) : plans;
  const status = (item: ImportPlan) =>
    item.status === 'INVALID'
      ? reason(item.error!)
      : item.status === 'DUPLICATE'
        ? t('Duplicate question')
        : item.status === 'UNANSWERED'
          ? t('Pending answer')
          : item.status === 'PUBLISHED'
            ? t('Published')
            : t('Draft');
  async function run() {
    if (request.current || !rows || !valid.length || done || valid.length + source.faqs.length > 3000) return;
    request.current = true;
    stop.current = false;
    setBusy(true);
    setError('');
    let count = 0;
    let started = false;
    try {
      const api = new RestApiClient();
      // The manager may have been open while someone else imported a file.
      const [current, catalog] = await Promise.all([
        fetchAllRestRecords<SupportFaq>(api, 'supportFaqs', 'id,question,language,scopeTags'),
        restCategoryStore(api).listCategories(),
      ]);
      if (stop.current) return;
      const verified = planFaqImport(rows.slice(headers ? 1 : 0), columns, defaults, current, catalog);
      if (
        valid.length + current.length > 3000 ||
        verified.some((item, index) => item.status !== plans[index].status)
      ) {
        setSource({ faqs: current, categories: catalog });
        setError(t('FAQs or categories changed. Review the updated preview before importing.'));
        setShowIssues(false);
        return;
      }
      started = true;
      await importFaqRows(
        api,
        verified,
        catalog,
        () => {
          count++;
          setSaved(count);
        },
        () => stop.current,
      );
      if (stop.current && count < valid.length) setError(t('Import stopped. Saved rows are kept.'));
    } catch (e) {
      setError(
        t('Import stopped at row {row}. Refresh before retrying.', { row: valid[count]?.number ?? '—' }) +
          ' ' +
          faqErrorMessage(e),
      );
    } finally {
      setBusy(false);
      setDone(started);
      request.current = false;
    }
  }
  const close = (pending = false) => onClose(done, pending);
  return (
    <section className="omni-faq__import">
      <style>{styles}</style>
      <header className="omni-faq__row">
        <h2>{t('Import FAQs')}</h2>
        <button type="button" disabled={busy} onClick={() => close()}>
          {done ? t('Back to FAQs') : t('Cancel')}
        </button>
      </header>
      {error && <div role="alert">{error}</div>}
      {!rows ? (
        <div className="omni-faq__panel omni-faq__form">
          <label>
            {t('Excel or CSV file')}
            <input
              type="file"
              accept=".xlsx,.csv,.tsv,.txt"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void load(file);
              }}
            />
          </label>
          <p>{t('Use up to 1,000 data rows, 100 columns and 4 MB per file.')}</p>
          <label>
            {t('Or paste cells from a spreadsheet')}
            <textarea
              rows={6}
              disabled={busy}
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              placeholder={t('Question, answer, categories, scopes, language')}
            />
          </label>
          <div>
            <button type="button" disabled={busy || !pasted.trim()} onClick={() => void load()}>
              {t('Review pasted cells')}
            </button>
          </div>
        </div>
      ) : (
        <>
          {!done && !busy && (
            <div className="omni-faq__panel omni-faq__form">
              <div className="omni-faq__row">
                <strong>{filename}</strong>
                {book.length > 1 && (
                  <select
                    aria-label={t('Worksheet')}
                    style={{ width: 'auto' }}
                    value={sheet}
                    onChange={(e) => select(book, Number(e.target.value), headers)}
                  >
                    {book.map((item, i) => (
                      <option key={i} value={i}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                )}
                <label style={{ display: 'flex', alignItems: 'center' }}>
                  <input
                    type="checkbox"
                    checked={headers}
                    onChange={(e) => select(book, sheet, e.target.checked)}
                  />
                  {t('First row contains headers')}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setBook([]);
                    setError('');
                  }}
                >
                  {t('Change file')}
                </button>
              </div>
              <h3>{t('Match columns')}</h3>
              <div className="omni-faq__mapping">
                {importFields.map((field) => (
                  <label key={field}>
                    {labels[field] + (field === 'question' ? ' *' : '')}
                    <select
                      value={columns[field]}
                      onChange={(e) => {
                        setColumns({ ...columns, [field]: Number(e.target.value) });
                        setShowIssues(false);
                        setError('');
                      }}
                    >
                      <option value={-1}>{field === 'question' ? t('Select a column') : t('Not mapped')}</option>
                      {titles.map((title, i) => (
                        <option key={i} value={i}>
                          {title}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              {repeated && <p role="alert">{t('Choose a different column for each field.')}</p>}
              <div className="omni-faq__mapping">
                <label>
                  {t('Default language')}
                  <select
                    value={defaults.language}
                    onChange={(e) =>
                      setDefaults({ ...defaults, language: e.target.value as ImportDefaults['language'] })
                    }
                  >
                    <option value="ES">Español</option>
                    <option value="CA">Català</option>
                    <option value="EN">English</option>
                  </select>
                </label>
                <label>
                  {t('Categories for empty cells')}
                  <input
                    value={defaults.categories}
                    placeholder={t('No category')}
                    onChange={(e) => setDefaults({ ...defaults, categories: e.target.value })}
                  />
                </label>
                {columns.scopes < 0 && (
                  <label>
                    {t('Default scopes')}
                    <input
                      value={defaults.scopes}
                      onChange={(e) => setDefaults({ ...defaults, scopes: e.target.value })}
                    />
                  </label>
                )}
              </div>
              <p>
                {t(
                  'Separate categories and scopes with commas or |. The first category is primary. New names are created on import.',
                )}
              </p>
              {columns.answer < 0 ? (
                <p role="status">{t('Without an answer column, all questions will be pending.')}</p>
              ) : (
                <label style={{ display: 'flex', alignItems: 'center' }}>
                  <input
                    type="checkbox"
                    checked={defaults.publish}
                    onChange={(e) => setDefaults({ ...defaults, publish: e.target.checked })}
                  />
                  {t('Publish answered FAQs immediately')}
                </label>
              )}
            </div>
          )}
          {columns.scopes >= 0 && valid.some((item) => !item.scopes.length) && !busy && !done && (
            <p role="status">{t('Questions with empty scopes will not appear in bot searches.')}</p>
          )}
          {busy || done ? (
            <div className="omni-faq__panel omni-faq__row" role="status">
              <strong>{t('{saved} of {total} FAQs imported', { saved, total: valid.length })}</strong>
              <progress value={saved} max={valid.length} />
              {busy ? (
                <button
                  type="button"
                  onClick={() => {
                    stop.current = true;
                  }}
                >
                  {t('Stop import')}
                </button>
              ) : (
                valid.slice(0, saved).some((item) => item.status === 'UNANSWERED') && (
                  <button type="button" onClick={() => close(true)}>
                    {t('Unanswered questions')}
                  </button>
                )
              )}
            </div>
          ) : (
            <div className="omni-faq__row">
              <strong>
                {defaults.publish
                  ? t('{count} to publish', { count: valid.length - pending })
                  : t('{count} drafts', { count: valid.length - pending })}
                {' · '}
                {t('{count} pending', { count: pending })}
                {' · '}
                {t('{count} skipped', { count: issues })}
              </strong>
              <button
                type="button"
                className="omni-faq__primary"
                disabled={!valid.length || valid.length + source.faqs.length > 3000}
                onClick={() => void run()}
              >
                {t('Import {count} FAQs', { count: valid.length })}
              </button>
            </div>
          )}
          {valid.length + source.faqs.length > 3000 && (
            <p role="alert">{t('This import would exceed the 3,000 FAQs supported by this view.')}</p>
          )}
          {issues > 0 && (
            <div className="omni-faq__row">
              <p>{t('Invalid and duplicate rows are skipped. Existing FAQs are never overwritten.')}</p>
              <button
                type="button"
                aria-pressed={showIssues}
                onClick={() => {
                  setLimit(20);
                  setShowIssues(!showIssues);
                }}
              >
                {showIssues ? t('Show all') : t('Review skipped rows')}
              </button>
            </div>
          )}
          {!plans.length && !repeated && (
            <p>
              {columns.question < 0
                ? t('Select the question column to preview the import.')
                : t('No data rows in this worksheet.')}
            </p>
          )}
          {plans.length > 0 && (
            <div className="omni-faq__panel omni-faq__preview-list">
              {preview.slice(0, limit).map((item) => (
                <article key={item.number} data-skip={!item.payload}>
                  <div>
                    <small>{t('Row {row}', { row: item.number })}</small>
                    <strong>{status(item)}</strong>
                  </div>
                  <div>
                    <strong>{item.question || '—'}</strong>
                    <p>{item.answer || t('Unanswered')}</p>
                  </div>
                  <div>
                    {item.categories.join(' · ') || t('No category')}
                    <small>{[item.payload?.language, ...item.scopes].filter(Boolean).join(' · ')}</small>
                  </div>
                </article>
              ))}
              {preview.length > limit && (
                <button type="button" onClick={() => setLimit((n) => n + 40)}>
                  {t('Show more questions')}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
const styles = `
.omni-faq__import { display:grid; gap:16px; grid-template-columns:minmax(0,1fr); container:faq-import / inline-size; }
.omni-faq__mapping { display:grid; gap:12px; grid-template-columns:repeat(auto-fit,minmax(min(100%,205px),1fr)); }
.omni-faq__preview-list article { display:grid; grid-template-columns:minmax(95px,1fr) minmax(0,4fr) minmax(0,2fr); gap:12px; padding-block:12px; }
.omni-faq__preview-list article+article { border-top:1px solid var(--faq-border); }
.omni-faq__preview-list small { display:block; }
.omni-faq__preview-list article > div:first-child { color:var(--faq-accent); }
.omni-faq__preview-list article[data-skip="true"] > div:first-child { color:var(--faq-error); }
.omni-faq__preview-list p { max-height:7em; overflow:auto; white-space:pre-wrap; }
@container faq-import (width < 560px) {
  .omni-faq__preview-list article { grid-template-columns:minmax(0,1fr); gap:6px; }
  .omni-faq__preview-list small { display:inline; margin-inline:6px; }
}
`;
