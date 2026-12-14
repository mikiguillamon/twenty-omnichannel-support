import { useWorkspaceAppearance, WorkspaceAppearanceBoundary } from './workspace-appearance-context.tsx';
import { workspaceAccentStyles } from '../lib/workspace-appearance.ts';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { t, AppPath, copyToClipboard, navigate, useColorScheme, useLocale, useLocation } from 'twenty-sdk/front-component';
import {
  CONVERSATION_PAGE_SIZE, CONVERSATION_SEARCH_LIMIT, CONVERSATION_VIEW_NAME_LIMIT,
  conversationChannels, conversationFollowUps, conversationStatuses, conversationTagLabels, isRecordUuid,
  loadConversationCatalog, loadConversationPage, loadConversationView, loadConversationViews, normalizeConversationFilters, saveConversationView, activeConversationFilterKeys,
  type ConversationCatalogItem, type ConversationFilters, type ConversationPage, type ConversationRow, type ConversationView,
} from '../lib/conversation-inbox.ts';
import {
  CONVERSATION_VIEW_PARAM, conversationViewLink, publishConversationViewLink, readConversationViewId,
} from '../lib/conversation-inbox-navigation.ts';
import {
  ConversationPanel, ConversationTable, InboxIcon, InboxSelect, InboxState, conversationCatalogLabel, type InboxCatalogs,
} from './conversation-inbox-list.tsx';
import { ConversationInboxStyles } from './conversation-inbox-styles.tsx';
import { stringTags, tagKey } from '../lib/tag-values.ts';

type LoadResult = { data: ConversationPage; key: string } | { error: string; key: string };
type ViewEditor = { id?: string; name: string };
type ActionMessage = { level: 'error' | 'success'; text: string };
const blankFilters: ConversationFilters = { sort: 'recent' };
const blankCatalogs: InboxCatalogs = { channels: [], types: [], categories: [] };
const channelOptions = Object.entries(conversationChannels);
const statusOptions = Object.entries(conversationStatuses);
const followUpOptions = Object.entries(conversationFollowUps);

function catalogOptions(locale: string, items: ConversationCatalogItem[], current?: string): Array<[string, string]> {
  const options = items.map((item): [string, string] => [item.id, conversationCatalogLabel(item)])
    .sort((a, b) => a[1].localeCompare(b[1], locale));
  if (current && !options.some(([id]) => id === current)) options.unshift([current, t('Saved selection')]);
  return options;
}

function listError(error: unknown): string {
  if (error && typeof error === 'object' && 'status' in error && (error.status === 401 || error.status === 403)) {
    return t('Your role does not have access to these conversations.');
  }
  return t('Could not load the inbox. Try again with the same filters.');
}

export function ConversationInbox() {
  return <WorkspaceAppearanceBoundary><ConversationInboxContent /></WorkspaceAppearanceBoundary>;
}

function ConversationInboxContent() {
  const theme = useColorScheme();
  const accent = useWorkspaceAppearance()?.theme?.accent;
  const colors = accent ? workspaceAccentStyles(accent, theme === 'dark' ? '#191B22' : '#FFFFFF') : undefined;
  const locale = useLocale();
  const location = useLocation();
  const pathname = location?.pathname ?? '';
  const linkedViewId = readConversationViewId(location?.search ?? '');
  const [filters, setFilters] = useState<ConversationFilters>(blankFilters);
  const [search, setSearch] = useState('');
  const [advancedFilters,setAdvancedFilters]=useState(false);
  const [compact,setCompact]=useState(false);
  const [customTagText, setCustomTagText] = useState('');
  const [viewId, setViewId] = useState<string | null>(null);
  const [appliedLink, setAppliedLink] = useState<string | null>(null);
  const [linkNotice, setLinkNotice] = useState('');
  const [catalogs, setCatalogs] = useState<InboxCatalogs>(blankCatalogs);
  const [catalogProblem, setCatalogProblem] = useState(false);
  const [views, setViews] = useState<ConversationView[] | null>(null);
  const [initialView, setInitialView] = useState<ConversationView | null>(null);
  const [fallbackLinkId, setFallbackLinkId] = useState<string | null>(null);
  const [viewsError, setViewsError] = useState(false);
  const [loadVersion, setLoadVersion] = useState(0);
  const [listVersion, setListVersion] = useState(0);
  const [pagination, setPagination] = useState<{ key: string; cursors: string[] }>({ key: '', cursors: [] });
  const [result, setResult] = useState<LoadResult | null>(null);
  const [selected, setSelected] = useState<ConversationRow | null>(null);
  const subjectButton = useRef<HTMLButtonElement>(null);
  const inboxHeading = useRef<HTMLHeadingElement>(null);
  const [editor, setEditor] = useState<ViewEditor | null>(null);
  const [menuName, setMenuName] = useState<string | null>(null);
  const [action, setAction] = useState<ActionMessage | null>(null);
  const [working, setWorking] = useState<'save' | 'menu' | null>(null);
  const [sharedLink, setSharedLink] = useState('');

  const filterKey = JSON.stringify(normalizeConversationFilters(filters));
  const cursors = pagination.key === filterKey ? pagination.cursors : [];
  const cursor = cursors.at(-1);
  const requestKey = JSON.stringify([filterKey, cursor, listVersion]);
  const waitingForView = linkedViewId !== null && appliedLink !== linkedViewId;
  const resolvingInitialView = waitingForView && views === null && linkedViewId !== fallbackLinkId;
  const loading = waitingForView || result?.key !== requestKey;
  const page = !loading && result && 'data' in result ? result.data : null;
  const error = !loading && result && 'error' in result ? result.error : '';
  const currentView = views?.find(item => item.id === viewId);
  const hasTagFilters = Boolean(filters.tag || filters.customTag || filters.categoryId);
  const activeKeys=activeConversationFilterKeys({...filters,search,customTag:customTagText});
  const hasFilters=activeKeys.length>0;
  const filterLabels:Record<string,string>={search:t('Search'),channel:t('Channel'),status:t('Status'),channelInstanceId:t('Account'),caseTypeId:t('Type'),categoryId:t('Category'),followUp:t('Follow-up'),tag:t('Tag'),customTag:t('Custom tag')};
  function removeFilter(key:typeof activeKeys[number]){
    if(key==='search')setSearch('');
    changeFilter(key,undefined);
  }

  useEffect(() => {
    if (selected || !subjectButton.current) return;
    const target = document.body.contains(subjectButton.current) ? subjectButton.current : inboxHeading.current;
    target?.focus?.({ preventScroll: true });
    subjectButton.current = null;
  }, [selected]);

  useEffect(() => {
    const timeout = setTimeout(() => {
      const next = normalizeConversationFilters({ search, customTag: customTagText });
      if (filters.search === next.search && filters.customTag === next.customTag) return;
      setFilters(previous => ({ ...previous, search: next.search, customTag: next.customTag }));
      setPagination({ key: '', cursors: [] });
    }, 250);
    return () => clearTimeout(timeout);
  }, [search, customTagText, filters.search, filters.customTag]);

  useEffect(() => {
    if (!linkedViewId) {
      if (!appliedLink) return;
      setAppliedLink(null);
      setLinkNotice('');
      return;
    }
    if (linkedViewId === appliedLink) return;
    function applyView(target?: ConversationView) {
      changeView(target);
      setLinkNotice(target ? '' : t('The linked view is no longer available or your role does not have access.'));
      setAppliedLink(linkedViewId);
    }
    if (views) {
      applyView(views.find(item => item.id === linkedViewId));
      return;
    }
    if (linkedViewId === fallbackLinkId) return;
    // Resolve a deep link without waiting for every page of the saved-view catalog.
    const controller = new AbortController();
    void loadConversationView(new RestApiClient(), linkedViewId, controller.signal).then(target => {
      if (controller.signal.aborted) return;
      setInitialView(target);
      applyView(target ?? undefined);
    }).catch(error => {
      if (controller.signal.aborted) return;
      if ([401, 403, 404].includes(error?.status)) applyView();
      else setFallbackLinkId(linkedViewId);
    });
    return () => controller.abort();
  }, [views, linkedViewId, appliedLink, fallbackLinkId]);

  useEffect(() => {
    if (waitingForView) return;
    const controller = new AbortController();
    const requestFilters = JSON.parse(filterKey) as ConversationFilters;
    void loadConversationPage(new RestApiClient(), requestFilters, cursor, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ key: requestKey, data });
    }).catch(reason => {
      if (!controller.signal.aborted) setResult({ key: requestKey, error: listError(reason) });
    });
    return () => controller.abort();
  }, [filterKey, cursor, requestKey, waitingForView]);

  useEffect(() => {
    if (resolvingInitialView) return;
    const controller = new AbortController();
    const { signal } = controller;
    const client = new RestApiClient();
    void Promise.allSettled([
      loadConversationCatalog(client, 'supportChannels', signal),
      loadConversationCatalog(client, 'supportTypes', signal),
      loadConversationCatalog(client, 'supportCategories', signal),
    ]).then(([channels, types, categories]) => {
      if (signal.aborted) return;
      setCatalogs({
        channels: channels.status === 'fulfilled' ? channels.value : [],
        types: types.status === 'fulfilled' ? types.value : [],
        categories: categories.status === 'fulfilled' ? categories.value : [],
      });
      setCatalogProblem([channels, types, categories].some(item => item.status === 'rejected'));
    });
    void loadConversationViews(client, signal).then(items => {
      if (signal.aborted) return;
      setViews(items);
      setViewsError(false);
    }).catch(() => {
      if (signal.aborted) return;
      // The direct read already authorized this view and applied its filters.
      setViews(previous => previous ?? (initialView ? [initialView] : []));
      setViewsError(true);
    });
    return () => controller.abort();
  }, [loadVersion, resolvingInitialView, initialView]);

  function changeView(item?: ConversationView) {
    setFilters(item?.filters ?? blankFilters);
    setSearch(item?.filters.search ?? '');
    setCustomTagText(item?.filters.customTag ?? '');
    setViewId(item?.id ?? null);
    setPagination({ key: '', cursors: [] });
    setSelected(null);
    setEditor(null);
    setMenuName(null);
    setAction(null);
    setSharedLink('');
  }

  function clearFilters() {
    setSearch('');
    setCustomTagText('');
    setFilters(blankFilters);
    setPagination({ key: '', cursors: [] });
    setSelected(null);
  }

  const changeFilter = useCallback(<K extends keyof ConversationFilters>(key: K, value: ConversationFilters[K]) => {
    if (key === 'customTag') setCustomTagText(String(value ?? ''));
    setFilters(previous => normalizeConversationFilters({ ...previous, [key]: value,
      ...(key === 'channel' ? { channelInstanceId: undefined } : {}),
    }));
    setPagination({ key: '', cursors: [] });
    setSelected(null);
  }, []);

  const selectConversation = useCallback((row: ConversationRow, trigger: HTMLButtonElement) => {
    subjectButton.current = trigger;
    setSelected(row);
  }, []);

  function sendViewToLocation(id: string | null) {
    const pageLayoutId = pathname.startsWith('/page/') ? pathname.slice('/page/'.length) : null;
    if (!isRecordUuid(pageLayoutId) || id === linkedViewId) return;
    void navigate(AppPath.PageLayoutPage, { pageLayoutId }, id ? { [CONVERSATION_VIEW_PARAM]: id } : undefined).catch(() => {
      // The in-page selection still works. A saved URL is always available via Copy link.
    });
  }

  function selectView(id: string) {
    changeView(views?.find(item => item.id === id));
    setLinkNotice('');
    sendViewToLocation(id || null);
  }

  async function submitView(event: FormEvent) {
    event.preventDefault();
    if (!editor?.name.trim() || working) return;
    setWorking('save');
    setAction(null);
    try {
      const item = await saveConversationView(new RestApiClient(), editor.name, { ...filters, search, customTag: customTagText }, editor.id);
      setViews(current => [...(current ?? []).filter(view => view.id !== item.id), item]
        .sort((a, b) => a.name.localeCompare(b.name, locale, { sensitivity: 'base' })));
      setViewId(item.id);
      setEditor(null);
      setSharedLink('');
      setAction({ level: 'success', text: t('View saved.') });
    } catch {
      setAction({ level: 'error', text: t('Could not save the view. Check the permissions for the Conversation Views object.') });
    } finally {
      setWorking(null);
    }
  }

  async function copyView() {
    if (!currentView) return;
    const link = conversationViewLink(pathname, currentView.id);
    if (!link) return;
    setSharedLink('');
    try {
      await copyToClipboard(location?.origin ? new URL(link, location.origin).href : link);
      setAction({ level: 'success', text: t('View link copied.') });
    } catch {
      setSharedLink(link);
      setAction({ level: 'error', text: t('Select the view link to copy it.') });
    }
  }

  async function addViewToMenu(event: FormEvent) {
    event.preventDefault();
    if (!currentView || working || !menuName?.trim()) return;
    setWorking('menu');
    setAction(null);
    try {
      const publication = await publishConversationViewLink(pathname, currentView, undefined, menuName);
      setMenuName(null);
      setAction({ level: 'success', text: publication === 'created' ? t('View added to the workspace menu.') : t('The view already has a shortcut. You can rename it under Administration → Shortcuts.') });
    } catch {
      setAction({ level: 'error', text: t('Could not add it to the menu. Check whether you have the Layouts permission or copy the link to add it from the Twenty menu.') });
    } finally {
      setWorking(null);
    }
  }

  function refresh() {
    setLoadVersion(n => n + 1);
    setListVersion(n => n + 1);
  }

  const accountOptions = useMemo(() => catalogOptions(locale, catalogs.channels.filter(
    item => !filters.channel || item.channelType === filters.channel,
  ), filters.channelInstanceId), [locale, catalogs.channels, filters.channel, filters.channelInstanceId]);
  const typeOptions = useMemo(() => advancedFilters ? catalogOptions(locale, catalogs.types, filters.caseTypeId) : [],
    [advancedFilters, locale, catalogs.types, filters.caseTypeId]);
  const categoryOptions = useMemo(() => advancedFilters ? catalogOptions(locale, catalogs.categories, filters.categoryId) : [],
    [advancedFilters, locale, catalogs.categories, filters.categoryId]);
  const viewOptions = useMemo(() => (views ?? (initialView ? [initialView] : [])).map(view => [view.id, view.name] as const),
    [views, initialView]);
  const accountLabel = filters.channel === 'EMAIL' ? t('Mailbox') : filters.channel === 'PHONE' ? t('Line') : t('Account or number');
  const searchHint = filters.channel === 'EMAIL' ? t('Search by subject or email') : filters.channel === 'PHONE'
    ? t('Search by phone or summary') : t('Search by subject, email, or phone');
  const shareAvailable = currentView ? Boolean(conversationViewLink(pathname, currentView.id)) : false;
  const hasUnsavedFilters = currentView && JSON.stringify(normalizeConversationFilters({ ...filters, search, customTag: customTagText })) !== JSON.stringify(currentView.filters);
  const tagOptions = useMemo(() => {
    if (!advancedFilters) return [];
    const options = new Map(Object.entries(conversationTagLabels).map(([value, label]) => [value, t(label)]));
    for (const tag of stringTags([...(page?.rows.flatMap(row => row.tags ?? []) ?? []), filters.tag])) {
      if (!options.has(tag)) options.set(tag, tag);
    }
    return [...options];
  }, [advancedFilters, page, filters.tag, locale]);
  const visibleCustomTags = useMemo(() => advancedFilters && result && 'data' in result
    ? stringTags(result.data.rows.flatMap(row => row.customTags ?? [])).sort((a, b) => a.localeCompare(b, locale)) : [],
    [advancedFilters, result, locale]);
  const selectedTagKey = tagKey(customTagText.trim());
  const selectedCustomTag = visibleCustomTags.find(tag => tagKey(tag) === selectedTagKey) ?? '';
  const pageStart = cursors.length * CONVERSATION_PAGE_SIZE + 1;
  const pageEnd = pageStart + (page?.rows.length ?? 0) - 1;

  return <section className="omni-inbox" data-theme={theme} data-compact={compact} style={colors ? {
    ['--inbox-accent' as string]: colors.ink, ['--inbox-icon' as string]: colors.ink, ['--inbox-accent-bg' as string]: colors.subtle,
    ['--inbox-action' as string]: colors.accent, ['--inbox-action-text' as string]: colors.onAccent,
    accentColor: colors.accent,
  } : undefined}>
    <ConversationInboxStyles />
    <fieldset className="omni-inbox__background" disabled={Boolean(selected)}>
      <header className="omni-inbox__header">
        <div className="omni-inbox__heading">
          <h1 ref={inboxHeading} tabIndex={-1}>{t('Conversations')}</h1>
          <button className="omni-inbox__control" type="button" onClick={refresh} disabled={loading}>
            <InboxIcon name="refresh" />{t('Refresh')}</button>
        </div>
        <div className="omni-inbox__toolbar" role="group" aria-label={t('Conversation views')}>
          <InboxSelect label={t('View')} value={viewId ?? ''} allLabel={t('All conversations')} options={viewOptions}
            disabled={views === null || working !== null} onChange={selectView} />
          <div className="omni-inbox__actions">
            {hasUnsavedFilters && <span className="omni-inbox__note">{t('Unsaved filters')}</span>}
            {currentView && <button type="button" className="omni-inbox__control" disabled={working !== null} onClick={() => { setMenuName(null); setEditor({ id: currentView.id, name: currentView.name }); }}>{t('Edit view')}</button>}
            {currentView && <button type="button" className="omni-inbox__control" disabled={!shareAvailable || working !== null} onClick={() => void copyView()}>{t('Copy link')}</button>}
            {currentView && <button type="button" className="omni-inbox__control" disabled={!shareAvailable || working !== null}
              onClick={() => { setEditor(null); setAction(null); setMenuName(currentView.name); }}>{t('Add to menu')}</button>}
            <button type="button" className="omni-inbox__control" data-primary="true" disabled={views === null || viewsError || working !== null}
              onClick={() => { setAction(null); setMenuName(null); setEditor({ name: '' }); }}>{t('Save view')}</button>
          </div>
        </div>
      </header>

      {editor && <form className="omni-inbox__view-editor" onSubmit={event => void submitView(event)}>
        <label className="omni-inbox__field"><span>{t('View name')}</span>
          <input className="omni-inbox__input" value={editor.name} maxLength={CONVERSATION_VIEW_NAME_LIMIT}
            placeholder={t('For example, ongoing email')} onChange={event => setEditor({ ...editor, name: event.target.value })} required disabled={working === 'save'} />
        </label>
        <button type="submit" className="omni-inbox__control" data-primary="true" disabled={!editor.name.trim() || working !== null}>{working === 'save' ? t('Saving…') : t('Save filters')}</button>
        <button type="button" className="omni-inbox__control" disabled={working === 'save'} onClick={() => setEditor(null)}>{t('Cancel')}</button>
      </form>}
      {menuName !== null && <form className="omni-inbox__view-editor" onSubmit={event => void addViewToMenu(event)}>
        <label className="omni-inbox__field"><span>{t('Menu name')}</span>
          <input className="omni-inbox__input" value={menuName} maxLength={CONVERSATION_VIEW_NAME_LIMIT}
            onChange={event => setMenuName(event.target.value)} required disabled={working === 'menu'} />
        </label>
        <button type="submit" className="omni-inbox__control" data-primary="true"
          disabled={menuName.trim().length < 2 || working !== null}>{working === 'menu' ? t('Adding…') : t('Create shortcut')}</button>
        <button type="button" className="omni-inbox__control" disabled={working === 'menu'} onClick={() => setMenuName(null)}>{t('Cancel')}</button>
      </form>}
      {action && <p className={action.level === 'error' ? 'omni-inbox__alert' : 'omni-inbox__notice'} role={action.level === 'error' ? 'alert' : 'status'}>{action.text}</p>}
      {sharedLink && <label className="omni-inbox__field" style={{ marginBottom: 12 }}><span>{t('View link')}</span><input className="omni-inbox__input" readOnly value={sharedLink} /></label>}
      {viewsError && <p className="omni-inbox__alert" role="status">{t('Saved views are unavailable. You can still use the inbox filters.')}</p>}
      {linkNotice && <p className="omni-inbox__alert" role="status">{linkNotice}</p>}

      <section className="omni-inbox__filterbar" aria-label={t('Filter conversations')}>
        <div className="omni-inbox__controls">
          <label className="omni-inbox__search"><InboxIcon name="search" />
            <input className="omni-inbox__input" type="search" aria-label={t('Search by subject, email, phone, or summary')} placeholder={searchHint}
              value={search} onChange={event => { setSearch(event.target.value); setSelected(null); }} maxLength={CONVERSATION_SEARCH_LIMIT} />
          </label>
          <label className="omni-inbox__visually-hidden" htmlFor="omni-inbox-order">{t('Activity order')}</label>
          <select className="omni-inbox__select" id="omni-inbox-order" value={filters.sort ?? 'recent'} onChange={event => changeFilter('sort', event.target.value as ConversationFilters['sort'])}>
            <option value="recent">{t('Newest first')}</option><option value="oldest">{t('Oldest first')}</option>
          </select>
          <button type="button" className="omni-inbox__control" aria-pressed={compact} onClick={()=>setCompact(v=>!v)}>{compact?t('Detailed view'):t('Compact view')}</button>
        </div>
        <div className="omni-inbox__filters omni-inbox__main-filters">
          <InboxSelect label={t('Channel')} value={filters.channel ?? ''} allLabel={t('All')} options={channelOptions.map(([value, label]) => [value, t(label)])} onChange={value => changeFilter('channel', value as ConversationFilters['channel'])} />
          <InboxSelect label={accountLabel} value={filters.channelInstanceId ?? ''} allLabel={t('All')} options={accountOptions} onChange={value => changeFilter('channelInstanceId', value)} />
          <InboxSelect label={t('Status')} value={filters.status ?? ''} allLabel={t('All')} options={statusOptions.map(([value, label]) => [value, t(label)])} onChange={value => changeFilter('status', value as ConversationFilters['status'])} />
          <button type="button" className="omni-inbox__control" aria-expanded={advancedFilters} onClick={() => setAdvancedFilters(v => !v)}>
            <InboxIcon name={advancedFilters ? 'up' : 'down'} />{advancedFilters ? t('Fewer filters') : t('More filters')}
          </button>
        </div>
        {advancedFilters&&<div className="omni-inbox__filters">
          <InboxSelect label={t('Type')} value={filters.caseTypeId ?? ''} allLabel={t('All')} options={typeOptions} onChange={value => changeFilter('caseTypeId', value)} />
          <InboxSelect label={t('Category')} value={filters.categoryId ?? ''} allLabel={t('All')} options={categoryOptions} onChange={value => changeFilter('categoryId', value)} />
          <InboxSelect label={t('Follow-up')} value={filters.followUp ?? ''} allLabel={t('All')} options={followUpOptions.map(([value, label]) => [value, t(label)])} onChange={value => changeFilter('followUp', value as ConversationFilters['followUp'])} />
          <InboxSelect label={t('Tag')} value={filters.tag ?? ''} allLabel={t('All')} options={tagOptions} onChange={value => changeFilter('tag', value)} />
          <label className="omni-inbox__field"><span>{t('Custom tag')}</span>
            <input className="omni-inbox__input" value={customTagText} maxLength={120} placeholder={t('Exact name')}
              onChange={event => { setCustomTagText(event.target.value); setSelected(null); }} />
          </label>
          {visibleCustomTags.length > 0 && <InboxSelect label={t('Visible custom tags')} value={selectedCustomTag}
            allLabel={t('Select a tag')} options={visibleCustomTags.map(tag => [tag, tag])} onChange={value => changeFilter('customTag', value)} />}
        </div>}
        {hasFilters && <div className="omni-inbox__actions omni-inbox__active-filters">
          {activeKeys.map(key => <button type="button" key={key} className="omni-inbox__pill omni-inbox__tag-action"
            aria-label={t('Remove filter:') + ' ' + filterLabels[key]} onClick={() => removeFilter(key)}>
            {filterLabels[key]} <InboxIcon name="close" />
          </button>)}
          <button type="button" className="omni-inbox__control" onClick={clearFilters}>{t('Clear filters')}</button>
        </div>}
        {catalogProblem && <p role="status" className="omni-inbox__note">{t('Some catalog filters are unavailable for your role.')}</p>}
      </section>
      <section className="omni-inbox__list" aria-label={t('Conversation results')}>
        {(loading || Boolean(page?.rows.length)) && <ConversationTable rows={page?.rows ?? []} loading={loading} catalogs={catalogs}
          onSelect={selectConversation}
          onFilterTag={changeFilter} selectedId={selected?.id ?? null} />}
        {error && <InboxState title={t('Could not load conversations')}>
          <p className="omni-inbox__note">{error}</p><button type="button" className="omni-inbox__control" onClick={() => setListVersion(n => n + 1)}>{t('Retry')}</button>
        </InboxState>}
        {page && page.rows.length === 0 && <InboxState title={page.nextCursor ? t('No matches in this batch') : hasFilters ? t('No matching conversations') : t('No conversations yet')}>
          {page.nextCursor && <p className="omni-inbox__note">{t('Select Next to continue searching the remaining conversations.')}</p>}
          {hasFilters && <button type="button" className="omni-inbox__control" onClick={clearFilters}>{t('Clear filters')}</button>}
        </InboxState>}
        {page && (page.rows.length > 0 || cursors.length > 0 || page.nextCursor) && <footer className="omni-inbox__pager">
          <span role="status">{hasTagFilters ? (page.rows.length === 1 ? t('1 match on this page') : t('{count} matches on this page', { count: page.rows.length })) :
            page.rows.length > 0 ? (page.totalCount === null ? `${pageStart}–${pageEnd}` : t('{start}–{end} of {total}', { start: pageStart, end: pageEnd, total: page.totalCount })) : t('Page {number}', { number: cursors.length + 1 })}</span>
          <div className="omni-inbox__actions">
            <button type="button" className="omni-inbox__control" disabled={!cursors.length} onClick={() => setPagination({ key: filterKey, cursors: cursors.slice(0, -1) })}><InboxIcon name="left" />{t('Previous')}</button>
            <button type="button" className="omni-inbox__control" disabled={!page.nextCursor || cursors.includes(page.nextCursor)} onClick={() => {
              if (page.nextCursor) setPagination({ key: filterKey, cursors: [...cursors, page.nextCursor] });
            }}>{t('Next')}<InboxIcon name="right" /></button>
          </div>
        </footer>}
      </section>
    </fieldset>
    {selected && <ConversationPanel key={selected.id} row={selected} catalogs={catalogs} onClose={() => setSelected(null)}
      onCategories={(patch,categories)=>{
        setCatalogs(previous=>({...previous,categories}));
        setSelected(current=>current?.id===selected.id?{...current,...patch}:current);
        setListVersion(n=>n+1);
      }}
      onStatusChange={status => {
        setSelected(current => current?.id === selected.id ? { ...current, status } : current);
        setListVersion(n => n + 1);
      }} />}
  </section>;
}
