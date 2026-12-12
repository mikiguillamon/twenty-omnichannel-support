import { useState, type ReactNode } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import { t, AppPath, navigate, useColorScheme, useLocale, useSelectedObjectMetadata } from 'twenty-sdk/front-component';
import { IDS } from '../constants/ids.ts';
import { findStandalonePageLayoutId } from '../lib/admin-navigation.ts';
import { Dashboards } from '../ui/dashboard-page.tsx';
import { FaqManagerEntry } from '../ui/faq-manager-page.tsx';
import { ChannelSetup } from '../ui/channel-setup-page.tsx';
import { ChannelPolicies } from '../ui/channel-policies-page.tsx';
import { NavigationPreflight } from '../ui/navigation-preflight.tsx';
import { DashboardNavigationManager } from '../ui/dashboard-navigation-manager.tsx';
import { workspaceAccentStyles } from '../lib/workspace-appearance.ts';
import { useWorkspaceAppearance, WorkspaceAppearanceBoundary } from '../ui/workspace-appearance-context.tsx';
import { WorkspaceAppearanceSettings } from '../ui/workspace-appearance-settings.tsx';
import { surface } from '../ui/surface-tokens.ts';
import { N8nIntegrationSettings } from '../ui/n8n-integration-settings.tsx';

const sections = [
  ['dashboards', 'Dashboards'],
  ['faqs', 'FAQs'],
  ['channels', 'Channels'],
  ['policies', 'Channel policies'],
  ['appearance', 'Workspace appearance'],
  ['n8n', 'n8n integration'],
  ['shortcuts', 'Shortcuts'],
  ['catalogs', 'Data and settings'],
] as const;

type Section = typeof sections[number][0];
const navigationGroups:{label:string;sections:readonly Section[]}[]=[
  {label:'Analytics',sections:['dashboards']},
  {label:'Support and knowledge',sections:['faqs','channels','policies']},
  {label:'Workspace',sections:['appearance','n8n','shortcuts','catalogs']},
];

const nativeObjects = [
  { label: 'Conversations', plural: 'supportCases', description: 'Cases, status, and follow-up' },
  { label: 'Messages', plural: 'supportMessages', description: 'Channel history' },
  { label: 'Channels', plural: 'supportChannels', description: 'Instances, provider, and status' },
  { label: 'FAQs', plural: 'supportFaqs', description: 'Content, languages, and scopes' },
  { label: 'Categories', plural: 'supportCategories', description: 'Conversation classification' },
  { label: 'Conversation types', plural: 'supportTypes', description: 'Type catalog' },
  { label: 'Evaluations', plural: 'supportEvaluations', description: 'Review and quality' },
  { label: 'External identities', plural: 'supportExternalIdentities', description: 'Contacts by provider' },
  { label: 'Identity aliases', plural: 'supportIdentityAliases', description: 'PN and LID identifiers' },
  { label: 'Support settings', plural: 'supportSettings', description: 'Technical settings' },
] as const;

const styles = `
.omni-admin {
  --omni-canvas: #f4f6f9;
  --omni-surface: #fff;
  --omni-ink: #172033;
  --omni-muted: #526079;
  --omni-line: #dce3ed;
  --omni-accent: #413bb6;
  --omni-accent-hover: #332e96;
  --omni-selected: #eeedff;
  --omni-focus: #504bc7;
  --omni-danger: #9e283a;
  background: var(--omni-canvas);
  color: var(--omni-ink);
  color-scheme: light;
  box-sizing: border-box;
  min-height: 100%;
  min-width: 0;
  width: 100%;
  padding: ${surface.pagePadding};
  container: omni-admin / inline-size;
  font: inherit;
  font-size: 13px;
  line-height: 1.45;
  overflow-wrap: anywhere;
  accent-color: var(--omni-accent);
}
.omni-admin[data-theme='dark'] {
  --omni-canvas: #1b222b;
  --omni-surface: #252d38;
  --omni-ink: #f2f5fb;
  --omni-muted: #bcc8d9;
  --omni-line: #46536a;
  --omni-accent: #b8b5ff;
  --omni-accent-hover: #d0cdff;
  --omni-selected: #35335b;
  --omni-focus: #c3bfff;
  --omni-danger: #ffadb6;
  color-scheme: dark;
}
.omni-admin[data-compact='true'] { background: transparent; padding: 0; }
.omni-admin__heading, .omni-admin__shortcut-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: ${surface.gap}px 16px;
  margin-bottom: 16px;
}
.omni-admin__heading h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 650;
  letter-spacing: -.025em;
  line-height: 1.2;
}
.omni-admin__tabs {
  display: flex;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 8px 32px;
  border-bottom: 1px solid var(--omni-line);
  margin-block-end: ${surface.sectionGap}px;
}
.omni-admin__nav-group { min-width: 0; }
.omni-admin__links { display: flex; flex-wrap: wrap; gap: 4px 20px; margin-top: 4px; }
.omni-admin__nav-label { display: block; color: var(--omni-muted); font-size: 12px; font-weight: 500; }
.omni-admin__tab, .omni-admin__record, .omni-admin__button, .omni-admin__switch {
  box-sizing: border-box;
  min-width: 0;
  max-width: 100%;
  font: inherit;
  color: inherit;
  cursor: pointer;
}
.omni-admin__tab {
  background: transparent;
  border: 0;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  padding: 8px 0;
  min-height: 40px;
  color: var(--omni-muted);
  font-weight: 550;
}
.omni-admin__tab:hover { color: var(--omni-ink); }
.omni-admin__tab[aria-current='true'] {
  color: var(--omni-accent);
  border-bottom-color: currentColor;
}
.omni-admin__button, .omni-admin__switch {
  border: 1px solid var(--omni-line);
  border-radius: ${surface.controlRadius}px;
  background: var(--omni-surface);
  font-size: 13px;
  line-height: 1.35;
  font-weight: 550;
  min-height: ${surface.controlHeight}px;
  padding: ${surface.buttonPadding};
}
.omni-admin__switch { display: none; height: ${surface.controlHeight}px; }
.omni-admin__button:hover:enabled { background: var(--omni-selected); }
.omni-admin__button--primary { color: var(--omni-action-text, #fff); background: var(--omni-action, var(--omni-accent)); border-color: transparent; }
.omni-admin__button--primary:hover:enabled { background: var(--omni-action, var(--omni-accent-hover)); filter: brightness(1.08); }
.omni-admin[data-theme='dark'] .omni-admin__button--primary { color: var(--omni-action-text, #1d193f); }
.omni-admin__button:disabled { opacity: .58; cursor: not-allowed; }
.omni-admin :where(button, select, input, summary):focus-visible {
  outline: 2px solid var(--omni-focus); outline-offset: 2px;
}
.omni-admin :where(input, select) { caret-color: var(--omni-accent); }
.omni-admin ::selection { background-color: var(--omni-selected); color: var(--omni-ink); }
.omni-admin__content { min-width: 0; }
.omni-admin__action-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.omni-admin__action-row [role='status'] { font-size: 12px; color: var(--omni-muted); }
.omni-admin__error { color: var(--omni-danger); font-size: .875rem; margin: 0 0 .75rem; }
.omni-admin__notice { display: grid; gap: .75rem; justify-items: start; }
.omni-admin__notice p { margin: 0; color: var(--omni-muted); }
.omni-admin__launch {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;
  padding-block: 16px;
  margin-bottom: ${surface.sectionGap}px;
  border-bottom: 1px solid var(--omni-line);
}
.omni-admin__launch h2 { margin: 0; font-size: 16px; font-weight: 650; }
.omni-admin__content h2.omni-admin__subtitle { margin: 0; font-size: 20px; font-weight: 650; letter-spacing: -.02em; }
.omni-admin__launch p { color: var(--omni-muted); font-size: .875rem; margin: .25rem 0 0; }
.omni-admin__records {
  list-style: none;
  padding: 0;
  margin: 8px 0 24px;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
  column-gap: 24px;
}
.omni-admin__record {
  display: grid;
  align-content: center;
  gap: 4px;
  width: 100%;
  min-height: 100%;
  border: 0;
  border-bottom: 1px solid var(--omni-line);
  padding: 12px 0;
  text-align: start;
  background: transparent;
}
.omni-admin__record:hover { background: var(--omni-selected); }
.omni-admin__record strong { font-size: 14px; font-weight: 600; }
.omni-admin__record span { color: var(--omni-muted); font-size: .8125rem; }
.omni-admin__details summary { cursor: pointer; font-size: 14px; font-weight: 600; padding-block: 8px; }
@container omni-admin (max-width: 1040px) {
  .omni-admin__nav-group { display: none; }
  .omni-admin__tabs { padding-bottom: 12px; margin-bottom: 16px; }
  .omni-admin__switch { display: block; width: min(100%, 360px); }
}
@container omni-admin (max-width: 560px) {
  .omni-admin__heading { gap: 8px; margin-bottom: 12px; flex-wrap: nowrap; }
  .omni-admin__heading h1 { font-size: 20px; min-width: 0; }
  .omni-admin__heading .omni-admin__button { flex: 0 0 auto; max-width: 44%; padding-inline: 8px; }
  .omni-admin__switch { width: 100%; height: 40px; }
  .omni-admin__switch, .omni-admin__button { min-height: 40px; }
  .omni-admin__content h2.omni-admin__subtitle { font-size: 18px; }
  .omni-admin__action-row > button { flex-grow: 1; }
}
`;

export function AdminFrame({ children, compact = false }: { children: ReactNode; compact?: boolean }) {
  return <WorkspaceAppearanceBoundary><ThemedAdminFrame compact={compact}>{children}</ThemedAdminFrame></WorkspaceAppearanceBoundary>;
}

function ThemedAdminFrame({ children, compact }: { children: ReactNode; compact: boolean }) {
  const scheme = useColorScheme();
  const accent = useWorkspaceAppearance()?.theme?.accent;
  const colors = accent ? workspaceAccentStyles(accent, scheme === 'dark' ? '#252D38' : '#FFFFFF') : undefined;
  return <div className="omni-admin" data-theme={scheme} data-compact={compact} style={colors ? {
    ['--omni-accent' as string]: colors.ink, ['--omni-action' as string]: colors.accent,
    ['--omni-action-text' as string]: colors.onAccent, ['--omni-focus' as string]: colors.ink,
    ['--omni-selected' as string]: colors.subtle, accentColor: colors.accent,
  } : undefined}>
    <style>{styles}</style>
    {children}
  </div>;
}

function useStandaloneNavigation() {
  const [pending, setPending] = useState<string | null>(null);
  const [navigationError, setNavigationError] = useState('');

  async function openPage(universalIdentifier: string, label: string) {
    setPending(universalIdentifier);
    setNavigationError('');
    try {
      const pageLayoutId = await findStandalonePageLayoutId(universalIdentifier);
      if (!pageLayoutId) throw new Error('STANDALONE_PAGE_UNAVAILABLE');
      await navigate(AppPath.PageLayoutPage, { pageLayoutId }, undefined, { surface: 'main' });
    } catch {
      setNavigationError(t('Could not open {label}. Check that Omnichannel is up to date and try again.', { label }));
    } finally {
      setPending(null);
    }
  }

  return { openPage, pending, navigationError, setNavigationError };
}

export function AdminWorkspace() {
  useLocale();
  const [section, setSection] = useState<Section>('dashboards');
  const { openPage, pending, navigationError, setNavigationError } = useStandaloneNavigation();

  function showSection(next: Section) {
    setSection(next);
    setNavigationError('');
  }

  async function openObject(objectNamePlural: string) {
    setNavigationError('');
    try {
      await navigate(AppPath.RecordIndexPage, { objectNamePlural });
    } catch {
      setNavigationError(t('Could not open the native view. Check your Twenty permissions.'));
    }
  }

  return <AdminFrame>
    <header className="omni-admin__heading">
      <h1>{t('Omnichannel administration')}</h1>
      <button className="omni-admin__button" type="button" disabled={pending !== null}
        onClick={() => void openPage(IDS.LAYOUT_CONVERSATION_INBOX, t('Conversations'))}>
        {pending === IDS.LAYOUT_CONVERSATION_INBOX ? t('Opening…') : t('Open conversations')}
      </button>
    </header>
    <nav className="omni-admin__tabs" aria-label={t('Administration sections')}>
      <select className="omni-admin__switch" aria-label={t('Administration sections')} value={section}
        onChange={event => showSection(event.target.value as Section)}>
        {navigationGroups.map(group => <optgroup key={group.label} label={t(group.label)}>
          {sections.filter(([key]) => group.sections.includes(key)).map(([key, label]) =>
            <option key={key} value={key}>{t(label)}</option>)}
        </optgroup>)}
      </select>
      {navigationGroups.map(group=><div key={group.label} className="omni-admin__nav-group" role="group" aria-label={t(group.label)}>
        <span className="omni-admin__nav-label">{t(group.label)}</span>
        <div className="omni-admin__links">
          {sections.filter(([key]) => group.sections.includes(key)).map(([key, label]) =>
            <button key={key} className="omni-admin__tab" type="button"
              aria-current={section === key} onClick={() => showSection(key)}>{t(label)}</button>)}
        </div>
      </div>)}
    </nav>
    {navigationError && <p className="omni-admin__error" role="alert">{navigationError}</p>}
    <div className="omni-admin__content">
      <div hidden={section!=='dashboards'} style={{display:section==='dashboards'?undefined:'none'}}><Dashboards embedded mode="studio" enableLinks enableMigration /></div>
      {section === 'faqs' && <FaqManagerEntry />}
      {section === 'channels' && <ChannelSetup />}
      {section === 'policies' && <ChannelPolicies />}
      {section === 'appearance' && <WorkspaceAppearanceSettings />}
      {section === 'n8n' && <N8nIntegrationSettings />}
      {section === 'shortcuts' && <>
        <div className="omni-admin__shortcut-heading">
          <h2 className="omni-admin__subtitle">{t('Menu shortcuts')}</h2>
          <button className="omni-admin__button" type="button" disabled={pending !== null}
            onClick={() => void openPage(IDS.LAYOUT_SUPPORT_HOME, t('Dashboards'))}>
            {pending === IDS.LAYOUT_SUPPORT_HOME ? t('Opening…') : t('Open dashboards')}
          </button>
        </div>
        <DashboardNavigationManager />
      </>}
      {section === 'catalogs' && <>
        <h2 className="omni-admin__subtitle">{t('Twenty tables')}</h2>
        <ul className="omni-admin__records">
          {nativeObjects.map(item => <li key={item.plural}>
            <button className="omni-admin__record" type="button" onClick={() => void openObject(item.plural)}>
              <strong>{t(item.label)}</strong>
              <span>{t(item.description)}</span>
            </button>
          </li>)}
        </ul>
        <details className="omni-admin__details">
          <summary>{t('Legacy shortcut migration')}</summary>
          <NavigationPreflight/>
        </details>
      </>}
    </div>
  </AdminFrame>;
}

export function OmnichannelAdminCenter() {
  const selectedObject = useSelectedObjectMetadata();
  const { openPage, pending, navigationError } = useStandaloneNavigation();

  if (selectedObject?.nameSingular === 'supportFaq') return <FaqManagerEntry />;

  return <AdminFrame compact>
    <section className="omni-admin__launch">
      <div>
        <h2>{t('Administration workspace')}</h2>
        <p>{t('Manage Omnichannel channels, FAQs, dashboards, and shortcuts.')}</p>
      </div>
      <button className="omni-admin__button omni-admin__button--primary" type="button" disabled={pending !== null}
        onClick={() => void openPage(IDS.LAYOUT_ADMIN_FULL, t('Omnichannel administration'))}>
        {pending ? t('Opening…') : t('Open administration')}
      </button>
    </section>
    {navigationError && <p className="omni-admin__error" role="alert">{navigationError}</p>}
    <N8nIntegrationSettings />
  </AdminFrame>;
}

export default defineFrontComponent({
  universalIdentifier: IDS.FRONT_ADMIN_CENTER,
  name: 'omnichannel-admin-center',
  description: 'Access Omnichannel administration from Twenty settings.',
  component: OmnichannelAdminCenter,
});
