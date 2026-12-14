import { FaqImportPanel } from './faq-import-panel.tsx';
import { CategoryPicker } from './category-picker.tsx';
import { categoryIds, categoryFields, resolveCategories, restCategoryStore } from '../lib/categories.ts';
import { useWorkspaceAppearance, WorkspaceAppearanceBoundary } from './workspace-appearance-context.tsx';
import { faqColors, faqStyles } from './faq-styles.ts';
import { faqErrorMessage } from './faq-error-message.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import {
  t, closeSidePanel, enqueueSnackbar, openCommandConfirmationModal, openSidePanelPage,
  SidePanelPages, useColorScheme, useFrontComponentId, useLocale, useSelectedObjectMetadata,
  useSelectedRecordIds,
} from 'twenty-sdk/front-component';
import { UnansweredFaqList } from './faq-unanswered-list.tsx';
import { IDS } from '../constants/ids.ts';
import {
  FAQ_FIELDS, blankFaqEditor, faqLanguageForLocale, editorFromFaq, faqEditorPayload, faqFromRestResponse, filterFaqs, groupFaqsByCategory,
} from '../lib/faq-manager.ts';
import type { FaqEditor, FaqStatus, SupportFaq, SupportFaqCategory } from '../lib/faq-manager.ts';
import { fetchAllRestRecords } from '../lib/rest-collections.ts';
import { stringTags } from '../lib/tag-values.ts';

const TAG_LABELS: Record<string, string> = { URGENTE: 'Urgent', INTERNA: 'Internal', FRECUENTE: 'Frequent', REVISAR: 'Needs review' };
const TAG_OPTIONS = Object.keys(TAG_LABELS);
const LANGUAGES: Record<string, string> = { CA: 'Català', ES: 'Español', EN: 'English' };
const STATUS: Record<string, string> = { DRAFT: 'Draft', PUBLISHED: 'Published', ARCHIVED: 'Archived' };
const INITIAL_VISIBLE = 40;

type FaqSidePanelProps = { recordId: string | null };

/** This component is rendered by Twenty inside its native side panel.
 * No app-owned Dialog, portal or global DOM access is necessary. */
function FaqEditorSidePanel({ recordId }: FaqSidePanelProps) {
  const faqLanguage = faqLanguageForLocale(useLocale());
  const dark = useColorScheme() === 'dark';
  const theme = useWorkspaceAppearance()?.theme;
  const [choices,setChoices]=useState<string[]>([]);
  const [editor, setEditor] = useState<FaqEditor | null>(null);
  const [previousFaq, setPreviousFaq] = useState<SupportFaq | undefined>(undefined);
  const [categories, setCategories] = useState<SupportFaqCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [advanced, setAdvanced] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    setError('');
    setLoading(true);
    setEditor(null);
    setPreviousFaq(undefined);
    setAdvanced(false);
    const api = new RestApiClient();
    void Promise.all([
      fetchAllRestRecords<SupportFaqCategory>(api, 'supportCategories', 'id,name,code,enabled'),
      recordId
        ? api.get('/rest/supportFaqs/' + encodeURIComponent(recordId), { query: { fields: FAQ_FIELDS, depth: 0 } })
        : Promise.resolve(null),
    ]).then(([nextCategories, faqResponse]) => {
      if (!live) return;
      const existing = recordId ? faqFromRestResponse(faqResponse, recordId) : undefined;
      setCategories(nextCategories);
      setPreviousFaq(existing);
      setChoices(categoryIds(existing??{}));
      setEditor(existing ? editorFromFaq(existing, faqLanguage) : blankFaqEditor(faqLanguage));
    }).catch(reason => {
      if (live) setError(reason instanceof Error && reason.message === 'FAQ_NOT_FOUND'
        ? t('The FAQ no longer exists or cannot be read.') : faqErrorMessage(reason));
    }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [recordId, faqLanguage]);

  function updateEditor<K extends keyof FaqEditor>(field: K, value: FaqEditor[K]) {
    setEditor(prev => prev ? { ...prev, [field]: value } : null);
  }
  async function save() {
    if (saving || loading || !editor) return;
    setSaving(true); setError('');
    try {
      const payload = faqEditorPayload(editor, previousFaq);
      const api = new RestApiClient();
      const catalog=categories.slice();
      const ids=await resolveCategories(restCategoryStore(api),catalog,choices,categoryIds(previousFaq??{}));
      Object.assign(payload,categoryFields(ids));
      if (recordId) await api.patch('/rest/supportFaqs/' + encodeURIComponent(recordId), payload);
      else await api.post('/rest/supportFaqs', payload);
      await enqueueSnackbar({
        message: t('FAQ saved. Select Refresh to see the changes in the list.'),
        variant: 'success',
      });
      await closeSidePanel();
    } catch (reason) { setError(faqErrorMessage(reason)); }
    finally { setSaving(false); }
  }

  return <section className="omni-faq omni-faq__editor" style={faqColors(dark, theme?.accent)}>
    <style>{faqStyles}</style>
    <header className="omni-faq__row">
      <div>
        <h2>{recordId ? t('Edit FAQ') : t('New FAQ')}</h2>
        <p>{t('Question and answer for the assistant.')}</p>
      </div>
      <button type="button" className="omni-faq__icon" title={t('Close editor')} aria-label={t('Close editor')} disabled={saving}
        onClick={() => void closeSidePanel()}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>
    </header>
    {loading && <p role="status">{t('Loading form…')}</p>}
    {error && <p role="alert">{error}</p>}
    {editor && <form className="omni-faq__form" onSubmit={event => { event.preventDefault(); void save(); }}>
      <CategoryPicker catalog={categories} values={choices} onChange={setChoices} disabled={saving}/>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 132px), 1fr))', gap: 12 }}>
        <label>{t('Language')}<select value={editor.language}
            onChange={e => updateEditor('language', e.target.value as FaqEditor['language'])}>
            {Object.entries(LANGUAGES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label>{t('Status')}<select value={editor.status}
            onChange={e => updateEditor('status', e.target.value as FaqStatus)}>
            <option value="DRAFT">{t('Draft')}</option>
            <option value="PUBLISHED">{t('Published')}</option>
            <option value="ARCHIVED">{t('Archived')}</option>
          </select>
        </label>
      </div>
      <label>{t('Question *')}<textarea required value={editor.question} rows={3} maxLength={2000}
          onChange={e => updateEditor('question', e.target.value)} />
      </label>
      <label>{t('Answer *')}<textarea required value={editor.answer} rows={7} maxLength={25000}
          onChange={e => updateEditor('answer', e.target.value)} />
      </label>
      <button type="button" aria-expanded={advanced} style={{ justifySelf: 'start' }} disabled={saving}
        onClick={() => setAdvanced(value => !value)}>
        {advanced ? t('Hide advanced options') : t('Show advanced options')}
      </button>
      {advanced && <div className="omni-faq__form">
        <label>{t('Scopes (separated by commas or line breaks)')}<textarea rows={3} value={editor.scopeTags}
            onChange={e => updateEditor('scopeTags', e.target.value)} />
        </label>
        <label>{t('Question variants (one per line)')}<textarea rows={4} value={editor.variants}
            onChange={e => updateEditor('variants', e.target.value)} />
        </label>
        <div className="omni-faq__actions">
          {TAG_OPTIONS.map(tag => <label key={tag}>
            <input type="checkbox" checked={editor.tags.includes(tag)}
              onChange={e => updateEditor('tags', e.target.checked
                ? [...editor.tags, tag] : editor.tags.filter(value => value !== tag))} />
            {t(TAG_LABELS[tag])}
          </label>)}
        </div>
        <label>{t('Custom tags (comma-separated)')}<input value={editor.customTags}
            onChange={e => updateEditor('customTags', e.target.value)} />
        </label>
        <label>{t('Reference URL (HTTPS)')}<input value={editor.sourceUrl}
            onChange={e => updateEditor('sourceUrl', e.target.value)} />
        </label>
        <label>{t('Reviewed by')}<input value={editor.updatedByReference}
            onChange={e => updateEditor('updatedByReference', e.target.value)} />
        </label>
      </div>}
      <div className="omni-faq__actions">
        <button type="button" disabled={saving}
          onClick={() => void closeSidePanel()}>{t('Cancel')}</button>
        <button type="submit" className="omni-faq__primary" disabled={saving}>
          {saving ? t('Saving…') : t('Save FAQ')}
        </button>
      </div>
    </form>}
  </section>;
}

function ActionIcon({ icon }: { icon: 'edit' | 'archive' | 'restore' }) {
  return <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    {icon === 'edit' && <>
      <path d="M12 20h9" />
      <path d="M16.6 3.8a2.1 2.1 0 0 1 3 3L9.4 17.1 5 18l.9-4.4L16.6 3.8Z" />
    </>}
    {icon === 'archive' && <>
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path d="M5 8v12h14V8M10 12h4" />
    </>}
    {icon === 'restore' && <>
      <path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" />
      <path d="M3 3v5h5" />
      <path d="M10 12h4" />
    </>}
  </svg>;
}

function FaqManager({ frontComponentId }: { frontComponentId: string }) {
  const locale = useLocale();
  const dark = useColorScheme() === 'dark';
  const theme = useWorkspaceAppearance()?.theme;
  const [faqs, setFaqs] = useState<SupportFaq[]>([]);
  const [categories, setCategories] = useState<SupportFaqCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [importing,setImporting]=useState(false);
  const [pendingBusy, setPendingBusy] = useState(false);
  const [tab, setTab] = useState<'faqs' | 'unanswered'>('faqs');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('active');
  const [language, setLanguage] = useState('all');
  const [scope, setScope] = useState('all');
  const [category,setCategory]=useState('all');
  const [compact,setCompact]=useState(false);
  const [tag, setTag] = useState('');
  const [customTag, setCustomTag] = useState('');
  const [expanded, setExpanded] = useState<string[]>([]);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  // Ref blocks repeated clicks before React commits the pending state.
  const statusRequests = useRef(new Set<string>());
  const [error, setError] = useState('');


  useEffect(() => {
    let live = true;
    setLoading(true);
    setLoadError('');
    setError('');
    const api = new RestApiClient();
    void Promise.all([
      fetchAllRestRecords<SupportFaq>(api, 'supportFaqs',
        FAQ_FIELDS),
      fetchAllRestRecords<SupportFaqCategory>(api, 'supportCategories', 'id,name,code,enabled'),
    ]).then(([nextFaqs, nextCategories]) => {
      if (live) { setFaqs(nextFaqs); setCategories(nextCategories); }
    }).catch(reason => { if (live) setLoadError(faqErrorMessage(reason)); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [refresh]);

  const categoryLabels = useMemo(() =>
    new Map(categories.map(cat => [cat.id, cat.name?.trim() || cat.code?.trim() || t('Unnamed')])),
  [categories, locale]);
  const editorialFaqs = useMemo(() => faqs.filter(faq => faq.status !== 'UNANSWERED'), [faqs]);
  const pendingCount = faqs.length - editorialFaqs.length;
  const scopes = useMemo(() => [...new Set(editorialFaqs.flatMap(row => row.scopeTags ?? []))].sort((a, b) => a.localeCompare(b)), [editorialFaqs]);
  const tags = useMemo(() => stringTags(editorialFaqs.flatMap(row => row.tags ?? [])).sort((a, b) => a.localeCompare(b, locale)), [editorialFaqs, locale]);
  const customTags = useMemo(() => stringTags(editorialFaqs.flatMap(row => row.customTags ?? [])).sort((a, b) => a.localeCompare(b, locale)), [editorialFaqs, locale]);
  const filtered = useMemo(() => filterFaqs(editorialFaqs, { query, status, language, scope, tag, customTag,category }),
    [editorialFaqs, query, status, language, scope, tag, customTag,category]);
  const groups=useMemo(()=>groupFaqsByCategory(filtered, categoryLabels, locale),[filtered,categoryLabels,locale]);
  const categoryOptions=[...new Set([...categoryLabels.keys(),...editorialFaqs.flatMap(categoryIds)])].sort((a,b)=>(categoryLabels.get(a)||a).localeCompare(categoryLabels.get(b)||b,locale));
  const hasFilters=Boolean(query||status!=='active'||language!=='all'||scope!=='all'||category!=='all'||tag||customTag);
  function resetFilters(){
    setQuery('');setStatus('active');setLanguage('all');setScope('all');setCategory('all');setTag('');setCustomTag('');setVisibleCount(INITIAL_VISIBLE);
  }
  const totalPublished = faqs.filter(faq => faq.status === 'PUBLISHED').length;
  const totalDrafts = faqs.filter(faq => faq.status === 'DRAFT').length;

  async function openEditor(recordId?: string) {
    setError('');
    try {
      await openSidePanelPage({
        page: SidePanelPages.ViewFrontComponent,
        frontComponentId,
        objectNameSingular: 'supportFaq',
        selectedRecordIds: recordId ? [recordId] : [],
        pageTitle: recordId ? t('Edit FAQ') : t('New FAQ'),
        pageIcon: 'IconBook',
        resetNavigationStack: true,
      });
    } catch {
      setError(t('Twenty could not open the editor. Make sure the app is up to date.'));
    }
  }
  async function updateStatus(faq: SupportFaq, next: FaqStatus) {
    if (loading || statusRequests.current.has(faq.id)) return;
    if (next === 'ARCHIVED') {
      const answer = await openCommandConfirmationModal({
        title: t('Archive this FAQ?'),
        subtitle: t('Bots will no longer be able to access it. You can restore it from the Archived filter.'),
        confirmButtonText: t('Archive'),
        confirmButtonAccent: 'danger',
      });
      if (answer !== 'confirm' || statusRequests.current.has(faq.id)) return;
    }
    statusRequests.current.add(faq.id);
    setBusyIds(current => new Set([...current, faq.id]));
    setError('');
    const publishedAt = next === 'PUBLISHED' && !faq.publishedAt
      ? new Date().toISOString() : faq.publishedAt;
    // Update only the affected FAQ; keep scroll, filters and expanded answers.
    setFaqs(current => current.map(row => row.id === faq.id
      ? {...row, status: next, publishedAt} : row));
    try {
      await new RestApiClient().patch('/rest/supportFaqs/' + encodeURIComponent(faq.id), {
        status: next,
        ...(next === 'PUBLISHED' && !faq.publishedAt ? {publishedAt} : {}),
      });
      // The native toast does not move the list or steal focus.
      void enqueueSnackbar({
        message: next === 'PUBLISHED' ? t('FAQ enabled') : next === 'DRAFT' ? t('FAQ disabled') : t('FAQ archived'),
        variant: 'success', duration: 2000, dedupeKey: 'faq-status-' + faq.id,
      }).catch(() => {});
    } catch (reason) {
      setFaqs(current => current.map(row => row.id === faq.id ? faq : row));
      setError((t('Could not change the FAQ status.') + ' ') + faqErrorMessage(reason));
    } finally {
      statusRequests.current.delete(faq.id);
      setBusyIds(current => {const nextIds=new Set(current);nextIds.delete(faq.id);return nextIds;});
    }
  }

  const shownGroups: { id:string; name: string; rows: SupportFaq[] }[] = [];
  let remaining = visibleCount;
  for (const group of groups) {
    if (remaining <= 0) break;
    const rows = group.rows.slice(0, remaining);
    if (rows.length) shownGroups.push({ id:group.id,name: group.name, rows });
    remaining -= rows.length;
  }

  return <div className="omni-faq omni-faq__manager" style={faqColors(dark, theme?.accent)}>
    <style>{faqStyles}</style>
    {importing?<FaqImportPanel faqs={faqs} categories={categories} onClose={(changed,pending)=>{
      setImporting(false);
      if(changed){resetFilters();setTab(pending?'unanswered':'faqs');setRefresh(n=>n+1);}
    }}/>:<>
    <header className="omni-faq__row">
      <div>
        <h2>{t('Frequently asked questions')}</h2>
        <p>
          {loading ? t('Loading FAQs…') : t('{count} FAQs · {published} published · {drafts} drafts', {
            count: editorialFaqs.length.toLocaleString(locale),
            published: totalPublished.toLocaleString(locale),
            drafts: totalDrafts.toLocaleString(locale),
          })}
        </p>
      </div>
      <div className="omni-faq__actions">
        <button type="button" disabled={loading || busyIds.size > 0 || pendingBusy} onClick={() => setRefresh(n => n + 1)}>{t('Refresh')}</button>
        <button type="button" disabled={loading||!!loadError||busyIds.size>0||pendingBusy} onClick={()=>setImporting(true)}>{t('Import FAQs')}</button>
        {tab === 'faqs' && <button type="button" className="omni-faq__primary" disabled={loading || busyIds.size > 0} onClick={() => void openEditor()}>{t('+ New FAQ')}</button>}
      </div>
    </header>

    <div role="group" aria-label={t('FAQ sections')} className="omni-faq__tabs">
      <button type="button" disabled={pendingBusy} aria-pressed={tab === 'faqs'}
        onClick={() => setTab('faqs')}>{t('FAQs')}</button>
      <button type="button" disabled={pendingBusy} aria-pressed={tab === 'unanswered'}
        onClick={() => setTab('unanswered')}>{t('Unanswered questions') + ' '}<span>{pendingCount.toLocaleString(locale)}</span>
      </button>
    </div>
    {(loadError || error) && <div role="alert" className="omni-faq__panel">{loadError || error}</div>}
    {tab === 'unanswered' ? <UnansweredFaqList
      faqs={faqs} categories={categories} onCategories={setCategories} loading={loading} loadFailed={Boolean(loadError)} onBusyChange={setPendingBusy}
      onChange={(id, faq) => setFaqs(current => faq === null ? current.filter(row => row.id !== id)
        : current.some(row => row.id === id) ? current.map(row => row.id === id ? faq : row) : [...current, faq])}
    /> : <>
      <section aria-label={t('Search and filter FAQs')} className="omni-faq__search">
        <div className="omni-faq__filters">
          <input aria-label={t('Search questions or answers')} value={query} onChange={e => { setQuery(e.target.value); setVisibleCount(INITIAL_VISIBLE); }}
            placeholder={t('Search questions, answers, or variants…')} />
          <select aria-label={t('Status')} value={status}
            onChange={e => { setStatus(e.target.value); setVisibleCount(INITIAL_VISIBLE); }}>
            <option value="active">{t('Active FAQs and drafts')}</option>
            <option value="all">{t('All statuses')}</option>
            <option value="PUBLISHED">{t('Published FAQs')}</option>
            <option value="DRAFT">{t('Drafts')}</option>
            <option value="ARCHIVED">{t('Archived FAQs')}</option>
          </select>
          <select aria-label={t('Category')} value={category} onChange={event=>{setCategory(event.target.value);setVisibleCount(INITIAL_VISIBLE);}}>
            <option value="all">{t('All categories')}</option><option value="none">{t('No category')}</option>
            {categoryOptions.map(id=><option key={id} value={id}>{categoryLabels.get(id)||(t('Category unavailable ·') + ' ')+id.slice(0,8)}</option>)}
          </select>
          <select aria-label={t('Language')} value={language}
            onChange={e => { setLanguage(e.target.value); setVisibleCount(INITIAL_VISIBLE); }}>
            <option value="all">{t('All languages')}</option><option value="CA">Català</option>
            <option value="ES">Español</option><option value="EN">English</option>
          </select>
          <select aria-label={t('Scope')} value={scope}
            onChange={e => { setScope(e.target.value); setVisibleCount(INITIAL_VISIBLE); }}>
            <option value="all">{t('All scopes')}</option>
            <option value="none">{t('No scope')}</option>
            {scopes.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
          <select aria-label={t('Tag')} value={tag}
            onChange={event => { setTag(event.target.value); setVisibleCount(INITIAL_VISIBLE); }}>
            <option value="">{t('All tags')}</option>
            {tags.map(value => <option key={value} value={value}>{t(TAG_LABELS[value] ?? value)}</option>)}
          </select>
          <select aria-label={t('Custom tag')} value={customTag}
            onChange={event => { setCustomTag(event.target.value); setVisibleCount(INITIAL_VISIBLE); }}>
            <option value="">{t('All custom tags')}</option>
            {customTags.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
      </section>

      {loading && <p role="status">{t('Loading workspace questions and categories…')}</p>}

      {!loading && <div className="omni-faq__row">
        <small aria-live="polite">{t('{results} in {categories}', {
          results: filtered.length === 1 ? t('1 result') : t('{count} results', { count: filtered.length.toLocaleString(locale) }),
          categories: groups.length === 1 ? t('1 category') : t('{count} categories', { count: groups.length.toLocaleString(locale) }),
        })}</small>
        <div className="omni-faq__actions">
          {hasFilters && <button type="button" onClick={resetFilters}>{t('Reset filters')}</button>}
          <button type="button" aria-pressed={compact} onClick={() => setCompact(value => !value)}>
            {compact ? t('Detailed view') : t('Compact view')}
          </button>
        </div>
      </div>}

      {!loading && !loadError && filtered.length === 0 && <div className="omni-faq__panel omni-faq__row">
        <strong>{editorialFaqs.length ? t('No FAQs match these filters.') : t('No FAQs yet.')}</strong>
        {hasFilters ? <button type="button" onClick={resetFilters}>{t('Reset filters')}</button>
          : <button type="button" className="omni-faq__primary" onClick={() => void openEditor()}>{t('Create FAQ')}</button>}
      </div>}
      {!loading && shownGroups.map(group => <section key={group.id} className="omni-faq__group">
        <h3>{group.name} <small>({groups.find(g => g.id === group.id)?.rows.length ?? group.rows.length})</small></h3>
        <div className="omni-faq__panel omni-faq__list" data-compact={compact}>
          {group.rows.map(faq => {
            const opened = expanded.includes(faq.id);
            const isPublished = faq.status === 'PUBLISHED';
            const canExpand = compact ? Boolean(faq.answer) : (faq.answer?.length ?? 0) > 220;
            return <article key={faq.id}>
              <div>
                <strong>{faq.question?.trim() || t('Untitled question')}</strong>
                <p className="omni-faq__answer" data-folded={canExpand && !opened}>{faq.answer || t('Unanswered')}</p>
                {canExpand && <button type="button" className="omni-faq__more"
                  aria-expanded={opened} onClick={() => setExpanded(current => current.includes(faq.id) ? current.filter(id => id !== faq.id) : [...current, faq.id])}>
                  {opened ? t('Show less') : t('Show full answer')}
                </button>}
                <div className="omni-faq__actions omni-faq__meta">
                  <span>{t(STATUS[faq.status || 'DRAFT'] || faq.status || 'Draft')}</span>
                  <span>· {LANGUAGES[faq.language || 'CA'] || t('Language not set')}</span>
                  {faq.scopeTags?.length ? <span>· {faq.scopeTags.join(', ')}</span> : <span>{t('· No scope')}</span>}
                  {categoryIds(faq).map(id=><button type="button" key={'category-'+id}
                    onClick={()=>{setCategory(id);setVisibleCount(INITIAL_VISIBLE);}}>{categoryLabels.get(id)||t('Category unavailable')}</button>)}
                  {stringTags(faq.tags).map(value => <button type="button" key={'tag-' + value}
                    aria-label={t('Filter by tag {tag}', { tag: t(TAG_LABELS[value] ?? value) })}
                    onClick={() => { setTag(value); setVisibleCount(INITIAL_VISIBLE); }}>{t(TAG_LABELS[value] ?? value)}</button>)}
                  {stringTags(faq.customTags).map(value => <button type="button" key={'custom-' + value}
                    aria-label={t('Filter by custom tag {tag}', { tag: value })}
                    onClick={() => { setCustomTag(value); setVisibleCount(INITIAL_VISIBLE); }}>{value}</button>)}
                </div>
              </div>
              <div className="omni-faq__actions">
                <button type="button" role="switch" aria-checked={isPublished}
                  aria-label={t('Turn on {question}', { question: faq.question || 'FAQ' })}
                  aria-busy={busyIds.has(faq.id)}
                  title={faq.status === 'ARCHIVED' ? t('Restore the FAQ before publishing it')
                    : isPublished ? t('Move FAQ to draft') : t('Publish FAQ')}
                  disabled={busyIds.has(faq.id) || faq.status === 'ARCHIVED'}
                  onClick={() => void updateStatus(faq, isPublished ? 'DRAFT' : 'PUBLISHED')}>
                  <span>{t('Enabled')}</span>
                </button>
                <button type="button" title={t('Edit FAQ')} aria-label={(t('Edit FAQ:') + ' ') + (faq.question || '')}
                  className="omni-faq__icon"
                  disabled={busyIds.has(faq.id)} onClick={() => void openEditor(faq.id)}>
                  <ActionIcon icon="edit" />
                </button>
                <button type="button" title={faq.status === 'ARCHIVED' ? t('Restore FAQ') : t('Archive FAQ')}
                  aria-label={(faq.status === 'ARCHIVED' ? (t('Restore FAQ:') + ' ') : (t('Archive FAQ:') + ' ')) + (faq.question || '')}
                  className="omni-faq__icon"
                  disabled={busyIds.has(faq.id)} onClick={() => void updateStatus(faq, faq.status === 'ARCHIVED' ? 'DRAFT' : 'ARCHIVED')}>
                  <ActionIcon icon={faq.status === 'ARCHIVED' ? 'restore' : 'archive'} />
                </button>
              </div>
            </article>;
          })}
        </div>
      </section>)}
      {!loading && filtered.length > visibleCount && <button type="button" style={{ alignSelf: 'center' }}
        onClick={() => setVisibleCount(value => value + INITIAL_VISIBLE)}>{t('Show more FAQs ({count} more)', { count: Math.min(INITIAL_VISIBLE, filtered.length - visibleCount) })}</button>}
    </>}
    </>}
  </div>;
}


export function FaqManagerEntry() {
  const objectMetadata = useSelectedObjectMetadata();
  const selectedRecordIds = useSelectedRecordIds();
  const frontComponentId = useFrontComponentId();

  // A standalone page has no selected object. The native side panel provides
  // the supportFaq context, even for a new FAQ without a selected record.
  return <WorkspaceAppearanceBoundary>
    {objectMetadata?.nameSingular === 'supportFaq'
      ? <FaqEditorSidePanel recordId={selectedRecordIds.length === 1 ? selectedRecordIds[0] : null} />
      : <FaqManager frontComponentId={frontComponentId} />}
  </WorkspaceAppearanceBoundary>;
}

