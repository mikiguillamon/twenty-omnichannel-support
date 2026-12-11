import { useWorkspaceAppearance, WorkspaceAppearanceBoundary } from './workspace-appearance-context.tsx';
import { workspacePrimary } from '../lib/workspace-appearance.ts';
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
const inputBase = { boxSizing: 'border-box' as const, width: '100%', borderRadius: 7, padding: '10px 12px', fontSize: 13, fontFamily: 'inherit' };

type FaqSidePanelProps = { recordId: string | null };

/** This component is rendered by Twenty inside its native side panel.
 * No app-owned Dialog, portal or global DOM access is necessary. */
function FaqEditorSidePanel({ recordId }: FaqSidePanelProps) {
  const faqLanguage = faqLanguageForLocale(useLocale());
  const dark = useColorScheme() === 'dark';
  const theme = useWorkspaceAppearance()?.theme;
  const [editor, setEditor] = useState<FaqEditor | null>(null);
  const [previousFaq, setPreviousFaq] = useState<SupportFaq | undefined>(undefined);
  const [categories, setCategories] = useState<SupportFaqCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [advanced, setAdvanced] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fg = dark ? '#F1F5F9' : '#20252D';
  const muted = dark ? '#A8B4C4' : '#667382';
  const border = dark ? '#465162' : '#E0E4EA';
  const surface = dark ? '#252B34' : '#FFFFFF';
  const fieldStyle = { ...inputBase, background: surface, color: fg, border: '1px solid ' + border };
  const buttonStyle = { border: '1px solid ' + border, background: surface, color: fg, padding: '8px 12px', borderRadius: 7, cursor: 'pointer', fontSize: 13 };
  const primaryStyle = { ...buttonStyle, ...workspacePrimary(theme, '#485BFA') };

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

  return <section style={{
    padding: '16px 18px 24px', display: 'flex', flexDirection: 'column', gap: 15,
    color: fg, fontFamily: 'inherit', boxSizing: 'border-box', width: '100%',
  }}>
    <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
      <div>
        <strong style={{ fontSize: 16 }}>{recordId ? t('Edit FAQ') : t('New FAQ')}</strong>
        <p style={{ color: muted, fontSize: 12, margin: '5px 0 0' }}>{t('Question and answer for the assistant.')}</p>
      </div>
      <button type="button" title={t('Close editor')} aria-label={t('Close editor')} disabled={saving}
        onClick={() => void closeSidePanel()} style={{ ...buttonStyle, padding: 6, display: 'inline-flex' }}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>
    </header>
    {loading && <p style={{ fontSize: 13, color: muted }}>{t('Loading form…')}</p>}
    {error && <p role="alert" style={{ fontSize: 13, color: dark ? '#FFB0B0' : '#B42318', margin: 0 }}>{error}</p>}
    {editor && <form onSubmit={event => { event.preventDefault(); void save(); }}
      style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <label style={{ fontSize: 12 }}>{t('Category')}<select style={{ ...fieldStyle, marginTop: 5 }} value={editor.categoryId}
          onChange={e => updateEditor('categoryId', e.target.value)}>
          <option value="">{t('No category')}</option>
          {categories.map(category => <option key={category.id} value={category.id}>
            {category.name?.trim() || category.code || t('Unnamed')}{category.enabled === false ? ' (inactiva)' : ''}
          </option>)}
        </select>
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}>
        <label style={{ fontSize: 12 }}>{t('Language')}<select style={{ ...fieldStyle, marginTop: 5 }} value={editor.language}
            onChange={e => updateEditor('language', e.target.value as FaqEditor['language'])}>
            {Object.entries(LANGUAGES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label style={{ fontSize: 12 }}>{t('Status')}<select style={{ ...fieldStyle, marginTop: 5 }} value={editor.status}
            onChange={e => updateEditor('status', e.target.value as FaqStatus)}>
            <option value="DRAFT">{t('Draft')}</option>
            <option value="PUBLISHED">{t('Published')}</option>
            <option value="ARCHIVED">{t('Archived')}</option>
          </select>
        </label>
      </div>
      <label style={{ fontSize: 12 }}>{t('Question *')}<textarea required value={editor.question} rows={3} maxLength={2000}
          style={{ ...fieldStyle, marginTop: 5, resize: 'vertical' }}
          onChange={e => updateEditor('question', e.target.value)} />
      </label>
      <label style={{ fontSize: 12 }}>{t('Answer *')}<textarea required value={editor.answer} rows={7} maxLength={25000}
          style={{ ...fieldStyle, marginTop: 5, resize: 'vertical' }}
          onChange={e => updateEditor('answer', e.target.value)} />
      </label>
      <button type="button" style={{ ...buttonStyle, alignSelf: 'flex-start' }} disabled={saving}
        onClick={() => setAdvanced(value => !value)}>
        {advanced ? t('Hide advanced options') : t('Show advanced options')}
      </button>
      {advanced && <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label style={{ fontSize: 12 }}>{t('Scopes (separated by commas or line breaks)')}<textarea style={{ ...fieldStyle, marginTop: 5 }} rows={3} value={editor.scopeTags}
            onChange={e => updateEditor('scopeTags', e.target.value)} />
        </label>
        <label style={{ fontSize: 12 }}>{t('Question variants (one per line)')}<textarea style={{ ...fieldStyle, marginTop: 5 }} rows={4} value={editor.variants}
            onChange={e => updateEditor('variants', e.target.value)} />
        </label>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {TAG_OPTIONS.map(tag => <label key={tag}
            style={{ fontSize: 12, display: 'inline-flex', gap: 5, alignItems: 'center' }}>
            <input type="checkbox" checked={editor.tags.includes(tag)}
              onChange={e => updateEditor('tags', e.target.checked
                ? [...editor.tags, tag] : editor.tags.filter(value => value !== tag))} />
            {t(TAG_LABELS[tag])}
          </label>)}
        </div>
        <label style={{ fontSize: 12 }}>{t('Custom tags (comma-separated)')}<input style={{ ...fieldStyle, marginTop: 5 }} value={editor.customTags}
            onChange={e => updateEditor('customTags', e.target.value)} />
        </label>
        <label style={{ fontSize: 12 }}>{t('Reference URL (HTTPS)')}<input style={{ ...fieldStyle, marginTop: 5 }} value={editor.sourceUrl}
            onChange={e => updateEditor('sourceUrl', e.target.value)} />
        </label>
        <label style={{ fontSize: 12 }}>{t('Reviewed by')}<input style={{ ...fieldStyle, marginTop: 5 }} value={editor.updatedByReference}
            onChange={e => updateEditor('updatedByReference', e.target.value)} />
        </label>
      </div>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', paddingTop: 7 }}>
        <button type="button" style={buttonStyle} disabled={saving}
          onClick={() => void closeSidePanel()}>{t('Cancel')}</button>
        <button type="submit" style={primaryStyle} disabled={saving}>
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

  const fg = dark ? '#F1F5F9' : '#20252D';
  const muted = dark ? '#A8B4C4' : '#667382';
  const border = dark ? '#465162' : '#E0E4EA';
  const surface = dark ? '#252B34' : '#FFFFFF';
  const background = dark ? '#1A2028' : '#F9FAFC';
  const fieldStyle = { ...inputBase, background: surface, color: fg, border: '1px solid ' + border };
  const buttonStyle = { border: '1px solid ' + border, background: surface, color: fg, padding: '8px 12px', borderRadius: 7, cursor: 'pointer', fontSize: 13 };
  const primaryStyle = { ...buttonStyle, ...workspacePrimary(theme, '#485BFA') };
  const cardStyle = { border: '1px solid ' + border, borderRadius: 9, background: surface, padding: '15px 18px' };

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
  const categoryOptions=[...new Set([...categoryLabels.keys(),...editorialFaqs.flatMap(row=>row.categoryId?[row.categoryId]:[])])].sort((a,b)=>(categoryLabels.get(a)||a).localeCompare(categoryLabels.get(b)||b,locale));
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

  return <div style={{ padding: '20px 22px', color: fg, background, minHeight: '100%', fontFamily: 'inherit', display: 'flex', flexDirection: 'column', gap: 18 }}>
    <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 650 }}>{t('Frequently asked questions')}</h2>
        <div style={{ fontSize: 13, color: muted, marginTop: 5 }}>
          {loading ? t('Loading FAQs…') : t('{count} FAQs · {published} published · {drafts} drafts', {
            count: editorialFaqs.length.toLocaleString(locale),
            published: totalPublished.toLocaleString(locale),
            drafts: totalDrafts.toLocaleString(locale),
          })}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <button type="button" style={buttonStyle} disabled={loading || busyIds.size > 0 || pendingBusy} onClick={() => setRefresh(n => n + 1)}>{t('Refresh')}</button>
        {tab === 'faqs' && <button type="button" style={primaryStyle} disabled={loading || busyIds.size > 0} onClick={() => void openEditor()}>{t('+ New FAQ')}</button>}
      </div>
    </header>

    <div role="group" aria-label={t('FAQ sections')} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      <button type="button" disabled={pendingBusy} aria-pressed={tab === 'faqs'} style={tab === 'faqs' ? primaryStyle : buttonStyle}
        onClick={() => setTab('faqs')}>{t('FAQs')}</button>
      <button type="button" disabled={pendingBusy} aria-pressed={tab === 'unanswered'} style={tab === 'unanswered' ? primaryStyle : buttonStyle}
        onClick={() => setTab('unanswered')}>{t('Unanswered questions') + ' '}<span style={{ marginInlineStart: 5, fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>{pendingCount.toLocaleString(locale)}</span>
      </button>
    </div>
    {(loadError || error) && <div role="alert" style={{ ...cardStyle, color: dark ? '#FFB0B0' : '#B42318' }}>{loadError || error}</div>}
    {tab === 'unanswered' ? <UnansweredFaqList
      faqs={faqs} categories={categories} loading={loading} loadFailed={Boolean(loadError)} onBusyChange={setPendingBusy}
      onChange={(id, faq) => setFaqs(current => faq === null ? current.filter(row => row.id !== id)
        : current.some(row => row.id === id) ? current.map(row => row.id === id ? faq : row) : [...current, faq])}
      styles={{ card: cardStyle, field: fieldStyle, button: buttonStyle, primary: primaryStyle, fg, muted }}
    /> : <>
      <section aria-label={t('Search and filter FAQs')} style={{ ...cardStyle,display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <input aria-label={t('Search questions or answers')} value={query} onChange={e => { setQuery(e.target.value); setVisibleCount(INITIAL_VISIBLE); }}
          placeholder={t('Search questions, answers, or variants…')} style={{ ...fieldStyle, flex: '3 1 270px', width: 'auto' }} />
        <select aria-label={t('Status')} value={status} style={{ ...fieldStyle, flex: '1 1 140px', width: 'auto' }}
          onChange={e => { setStatus(e.target.value); setVisibleCount(INITIAL_VISIBLE); }}>
          <option value="active">{t('Active FAQs and drafts')}</option>
          <option value="all">{t('All statuses')}</option>
          <option value="PUBLISHED">{t('Published FAQs')}</option>
          <option value="DRAFT">{t('Drafts')}</option>
          <option value="ARCHIVED">{t('Archived FAQs')}</option>
        </select>
        <select aria-label={t('Category')} value={category} style={{...fieldStyle,flex:'1 1 155px',width:'auto'}} onChange={event=>{setCategory(event.target.value);setVisibleCount(INITIAL_VISIBLE);}}>
          <option value="all">{t('All categories')}</option><option value="none">{t('No category')}</option>
          {categoryOptions.map(id=><option key={id} value={id}>{categoryLabels.get(id)||(t('Category unavailable ·') + ' ')+id.slice(0,8)}</option>)}
        </select>
        <select aria-label={t('Language')} value={language} style={{ ...fieldStyle, flex: '1 1 120px', width: 'auto' }}
          onChange={e => { setLanguage(e.target.value); setVisibleCount(INITIAL_VISIBLE); }}>
          <option value="all">{t('All languages')}</option><option value="CA">Català</option>
          <option value="ES">Español</option><option value="EN">English</option>
        </select>
        <select aria-label={t('Scope')} value={scope} style={{ ...fieldStyle, flex: '1 1 150px', width: 'auto' }}
          onChange={e => { setScope(e.target.value); setVisibleCount(INITIAL_VISIBLE); }}>
          <option value="all">{t('All scopes')}</option>
          <option value="none">{t('No scope')}</option>
          {scopes.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
        <select aria-label={t('Tag')} value={tag} style={{ ...fieldStyle, flex: '1 1 150px', width: 'auto' }}
          onChange={event => { setTag(event.target.value); setVisibleCount(INITIAL_VISIBLE); }}>
          <option value="">{t('All tags')}</option>
          {tags.map(value => <option key={value} value={value}>{t(TAG_LABELS[value] ?? value)}</option>)}
        </select>
        <select aria-label={t('Custom tag')} value={customTag} style={{ ...fieldStyle, flex: '1 1 150px', width: 'auto' }}
          onChange={event => { setCustomTag(event.target.value); setVisibleCount(INITIAL_VISIBLE); }}>
          <option value="">{t('All custom tags')}</option>
          {customTags.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
      </section>

      {loading && <p style={{ color: muted }}>{t('Loading workspace questions and categories…')}</p>}

      {!loading && <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 12, color: muted, flexWrap: 'wrap' }}>
        <span>{t('{results} in {categories}', {
          results: filtered.length === 1 ? t('1 result') : t('{count} results', { count: filtered.length.toLocaleString(locale) }),
          categories: groups.length === 1 ? t('1 category') : t('{count} categories', { count: groups.length.toLocaleString(locale) }),
        })}</span>
        <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{hasFilters&&<button type="button" style={buttonStyle} onClick={resetFilters}>{t('Reset filters')}</button>}<button type="button" aria-pressed={compact} style={buttonStyle} onClick={()=>setCompact(v=>!v)}>{compact?t('Detailed view'):t('Compact view')}</button></div>
      </div>}

      {!loading && !loadError && filtered.length === 0 && <div style={{...cardStyle,display:'grid',gap:10}}><strong>{editorialFaqs.length?t('No FAQs match these filters.'):t('No FAQs yet.')}</strong><div>{hasFilters?<button type="button" style={buttonStyle} onClick={resetFilters}>{t('Reset filters')}</button>:<button type="button" style={primaryStyle} onClick={()=>void openEditor()}>{t('Create FAQ')}</button>}</div></div>}
      {!loading && shownGroups.map(group => <section key={group.id} style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        <h3 style={{ textTransform: 'uppercase', fontSize: 12, letterSpacing: 0.5, color: muted, margin: '11px 0 2px' }}>{group.name} ({groups.find(g => g.id === group.id)?.rows.length ?? group.rows.length})</h3>
        {group.rows.map(faq => {
          const opened = expanded.includes(faq.id);
          const isPublished = faq.status === 'PUBLISHED';
          return <article key={faq.id} style={{...cardStyle,...(compact?{padding:'10px 12px'}:{})}}>
            <div style={{ display: 'flex', gap: 14, justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 340px', minWidth: 0 }}>
                <div style={{ fontWeight: 650, fontSize: 13, lineHeight: 1.5, overflowWrap: 'anywhere' }}>
                  {faq.question?.trim() || t('Untitled question')}
                </div>
                <p style={{ fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
                  color: muted, margin: '6px 0 8px', ...(opened ? {} : {
                    display: '-webkit-box', WebkitLineClamp: compact?1:3, WebkitBoxOrient: 'vertical' as const, overflow: 'hidden',
                  }) }}>{faq.answer || t('Unanswered')}</p>
                {(compact?Boolean(faq.answer):(faq.answer?.length ?? 0) > 220) && <button type="button" style={{ ...buttonStyle, padding: '3px 7px', fontSize: 11 }}
                  aria-expanded={opened} onClick={() => setExpanded(current => current.includes(faq.id) ? current.filter(id => id !== faq.id) : [...current, faq.id])}>
                  {opened ? t('Show less') : t('Show full answer')}
                </button>}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8, fontSize: 11, color: muted }}>
                  <span>{t(STATUS[faq.status || 'DRAFT'] || faq.status || 'Draft')}</span>
                  <span>· {LANGUAGES[faq.language || 'CA'] || t('Language not set')}</span>
                  {faq.scopeTags?.length ? <span>· {faq.scopeTags.join(', ')}</span> : <span>{t('· No scope')}</span>}
                  {stringTags(faq.tags).map(value => <button type="button" key={'tag-' + value}
                    style={{ ...buttonStyle, padding: '2px 6px', fontSize: 11 }} aria-label={t('Filter by tag {tag}', { tag: t(TAG_LABELS[value] ?? value) })}
                    onClick={() => { setTag(value); setVisibleCount(INITIAL_VISIBLE); }}>{t(TAG_LABELS[value] ?? value)}</button>)}
                  {stringTags(faq.customTags).map(value => <button type="button" key={'custom-' + value}
                    style={{ ...buttonStyle, padding: '2px 6px', fontSize: 11 }} aria-label={t('Filter by custom tag {tag}', { tag: value })}
                    onClick={() => { setCustomTag(value); setVisibleCount(INITIAL_VISIBLE); }}>{value}</button>)}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexShrink: 0 }}>
                <button type="button" role="switch" aria-checked={isPublished}
                  aria-label={t('Turn on {question}', { question: faq.question || 'FAQ' })}
                  aria-busy={busyIds.has(faq.id)}
                  title={faq.status === 'ARCHIVED' ? t('Restore the FAQ before publishing it')
                    : isPublished ? t('Move FAQ to draft') : t('Publish FAQ')}
                  disabled={busyIds.has(faq.id) || faq.status === 'ARCHIVED'}
                  onClick={() => void updateStatus(faq, isPublished ? 'DRAFT' : 'PUBLISHED')}
                  style={{
                    border: 0, background: 'transparent', color: muted, cursor: 'pointer',
                    fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 7, padding: '5px 3px',
                    opacity: faq.status === 'ARCHIVED' ? 0.55 : busyIds.has(faq.id) ? 0.7 : 1,
                  }}>
                  <span aria-hidden="true" style={{
                    position: 'relative', display: 'inline-block', height: 20, width: 36,
                    borderRadius: 20, background: isPublished ? theme?.accent ?? '#4C5DFF' : dark ? '#606878' : '#CDD3DD',
                    transition: 'background-color 0.15s ease',
                  }}>
                    <span style={{
                      position: 'absolute', top: 2, left: isPublished ? 18 : 2,
                      height: 16, width: 16, borderRadius: 10, background: '#FFFFFF',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.18)', transition: 'left 0.15s ease',
                    }} />
                  </span>
                  <span>{t('Enabled')}</span>
                </button>
                <button type="button" title={t('Edit FAQ')} aria-label={(t('Edit FAQ:') + ' ') + (faq.question || '')}
                  style={{
                    ...buttonStyle, padding: 6, borderColor: 'transparent', background: 'transparent',
                    display: 'inline-flex', justifyContent: 'center', alignItems: 'center',
                  }}
                  disabled={busyIds.has(faq.id)} onClick={() => void openEditor(faq.id)}>
                  <ActionIcon icon="edit" />
                </button>
                <button type="button" title={faq.status === 'ARCHIVED' ? t('Restore FAQ') : t('Archive FAQ')}
                  aria-label={(faq.status === 'ARCHIVED' ? (t('Restore FAQ:') + ' ') : (t('Archive FAQ:') + ' ')) + (faq.question || '')}
                  style={{
                    ...buttonStyle, padding: 6, borderColor: 'transparent', background: 'transparent',
                    display: 'inline-flex', justifyContent: 'center', alignItems: 'center',
                  }}
                  disabled={busyIds.has(faq.id)} onClick={() => void updateStatus(faq, faq.status === 'ARCHIVED' ? 'DRAFT' : 'ARCHIVED')}>
                  <ActionIcon icon={faq.status === 'ARCHIVED' ? 'restore' : 'archive'} />
                </button>
              </div>
            </div>
          </article>;
        })}
      </section>)}
      {!loading && filtered.length > visibleCount && <button type="button" style={{ ...buttonStyle, alignSelf: 'center' }}
        onClick={() => setVisibleCount(value => value + INITIAL_VISIBLE)}>{t('Show more FAQs ({count} more)', { count: Math.min(INITIAL_VISIBLE, filtered.length - visibleCount) })}</button>}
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

