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
  --omni-canvas: #f8fafc;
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
  padding: clamp(1rem, 2.4vw, 2.75rem);
}
.omni-admin[data-theme='dark'] {
  --omni-canvas: #1d232c;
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
  gap: .75rem 1rem;
  margin-bottom: 1.25rem;
}
.omni-admin__heading h1 {
  margin: 0;
  font-size: 1.625rem;
  font-weight: 650;
  letter-spacing: -.025em;
  line-height: 1.2;
}
.omni-admin__tabs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: .125rem .625rem;
  border-bottom: 1px solid var(--omni-line);
  margin-block-end: 1.375rem;
}
.omni-admin__nav-group { display:flex; flex-wrap:wrap; align-items:center; gap:.2rem .4rem; padding:.25rem .75rem .4rem 0; }
.omni-admin__nav-label { width:100%; color:var(--omni-muted); font-size:.6875rem; letter-spacing:.025em; font-weight:600; }
.omni-admin__tab { border-radius:6px 6px 0 0; }
.omni-admin__tab, .omni-admin__record, .omni-admin__button {
  font: inherit;
  color: inherit;
  cursor: pointer;
}
.omni-admin__tab {
  background: transparent;
  border: 0;
  border-bottom: 2px solid transparent;
  padding: .625rem .45rem .75rem;
  min-height: 2.75rem;
  color: var(--omni-muted);
}
.omni-admin__tab:hover { color: var(--omni-ink); }
.omni-admin__tab[aria-current='true'] {
  color: var(--omni-accent);
  border-bottom-color: currentColor;
  font-weight: 650;
}
.omni-admin__button {
  border: 1px solid var(--omni-line);
  border-radius: .5rem;
  background: var(--omni-surface);
  font-size: .875rem;
  font-weight: 600;
  min-height: 2.5rem;
  padding: .5rem .85rem;
}
.omni-admin__button:hover { background: var(--omni-selected); }
.omni-admin__button--primary { color: var(--omni-action-text, #fff); background: var(--omni-action, var(--omni-accent)); border-color: transparent; }
.omni-admin__button--primary:hover { background: var(--omni-action, var(--omni-accent-hover)); filter: brightness(1.08); }
.omni-admin[data-theme='dark'] .omni-admin__button--primary { color: var(--omni-action-text, #1d193f); }
.omni-admin__button:disabled { opacity: .65; cursor: wait; }
.omni-admin__tab:focus-visible, .omni-admin__button:focus-visible, .omni-admin__record:focus-visible,
.omni-admin__details summary:focus-visible { outline: 2px solid var(--omni-focus); outline-offset: 2px; }
.omni-admin__content { min-width: 0; }
.omni-admin__error { color: var(--omni-danger); font-size: .875rem; margin: 0 0 .75rem; }
.omni-admin__notice { display: grid; gap: .75rem; justify-items: start; }
.omni-admin__notice p { margin: 0; color: var(--omni-muted); }
.omni-admin__launch {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: .875rem 1rem;
  padding-block: .875rem;
}
.omni-admin__launch h2, .omni-admin__content h2.omni-admin__subtitle { margin: 0; font-size: 1rem; font-weight: 650; }
.omni-admin__launch p { color: var(--omni-muted); font-size: .875rem; margin: .25rem 0 0; }
.omni-admin__records {
  list-style: none;
  padding: 0;
  margin: .625rem 0 1.5rem;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
  column-gap: 1rem;
}
.omni-admin__record {
  display: grid;
  align-content: center;
  gap: .2rem;
  width: 100%;
  min-height: 3.75rem;
  border: 0;
  border-bottom: 1px solid var(--omni-line);
  padding: .625rem .5rem;
  text-align: start;
  background: transparent;
}
.omni-admin__record:hover { background: var(--omni-selected); }
.omni-admin__record span { color: var(--omni-muted); font-size: .8125rem; }
.omni-admin__details summary { cursor: pointer; font-weight: 600; padding-block: .5rem; }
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
      {navigationGroups.map(group=><div key={group.label} className="omni-admin__nav-group" role="group" aria-label={t(group.label)}>
        <span className="omni-admin__nav-label">{t(group.label)}</span>
        {sections.filter(([key])=>group.sections.includes(key)).map(([key,label])=><button key={key} className="omni-admin__tab" type="button"
          aria-current={section===key} onClick={()=>{setSection(key);setNavigationError('');}}>{t(label)}</button>)}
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
