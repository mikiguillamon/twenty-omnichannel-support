import { useWorkspaceAppearance, WorkspaceAppearanceBoundary } from '../ui/workspace-appearance-context.tsx';
import { faqColors, faqStyles } from '../ui/faq-styles.ts';
import { useEffect, useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent, PageLayoutType } from 'twenty-sdk/define';
import { t, useColorScheme, useSelectedRecordIds } from 'twenty-sdk/front-component';
import { IDS } from '../constants/ids.ts';
import { GENERAL_FAQ_SCOPE, normalizeFaqScope, normalizeFaqScopes } from '../lib/faq-scopes.ts';

type Faq = { id: string; scopeTags?: string[] | null };
function faqRecord(raw: unknown): Faq | null {
  if (!raw || typeof raw !== 'object') return null;
  const root = raw as Record<string, unknown>;
  const data = root.data && typeof root.data === 'object' ? root.data as Record<string, unknown> : root;
  const record = data.supportFaq ?? data.record;
  return record && typeof record === 'object' && !Array.isArray(record) ? record as Faq : null;
}

function FaqScopeEditor() {
  const [faqId] = useSelectedRecordIds();
  return <WorkspaceAppearanceBoundary><SelectedFaqScopeEditor key={faqId} faqId={faqId} /></WorkspaceAppearanceBoundary>;
}

function SelectedFaqScopeEditor({ faqId }: { faqId: string | undefined }) {
  const dark = useColorScheme() === 'dark';
  const theme = useWorkspaceAppearance()?.theme;
  const [scopes, setScopes] = useState<string[] | null>(null);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(Boolean(faqId));
  const [saving, setSaving] = useState(false);
  const canEdit = Boolean(faqId) && scopes !== null && !saving;

  useEffect(() => {
    let active = true;
    if (!faqId) return;
    void new RestApiClient().get('/rest/supportFaqs/' + encodeURIComponent(faqId))
      .then((response: unknown) => {
        if (!active) return;
        const record = faqRecord(response);
        if (!record || record.id !== faqId || (record.scopeTags !== null && !Array.isArray(record.scopeTags))) {
          throw new Error('FAQ scope unavailable');
        }
        setScopes(record.scopeTags ?? []);
      }).catch(() => { if (active) setError(t('Could not load the FAQ scope.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [faqId]);

  const add = () => {
    if (scopes === null || saving) return;
    try {
      const value = normalizeFaqScope(input);
      setScopes(normalizeFaqScopes([...scopes, value]));
      setInput(''); setError(''); setFeedback('');
    } catch (cause) { setError(cause instanceof Error ? t(cause.message) : t('Invalid scope')); }
  };
  const save = async () => {
    if (!faqId || scopes === null || saving) return;
    setSaving(true); setError(''); setFeedback('');
    try {
      const values = normalizeFaqScopes(scopes);
      await new RestApiClient().patch('/rest/supportFaqs/' + encodeURIComponent(faqId), { scopeTags: values });
      setScopes(values);
      setFeedback(t('Scope saved.'));
    } catch { setError(t('Could not save. Check the FAQ permissions.')); }
    finally { setSaving(false); }
  };

  return <section className="omni-faq omni-faq__scope" style={faqColors(dark, theme?.accent)}>
    <style>{faqStyles}</style>
    <div>
      <h2>{t('Scope of this FAQ')}</h2>
      <p>{t('A bot with the VERANO scope will read FAQs in both GENERAL and VERANO. An FAQ needs a scope and Published status for the bot to access it.')}</p>
    </div>
    {loading && <p role="status">{t('Loading scope…')}</p>}
    {scopes !== null && <div className="omni-faq__actions">
      {scopes.map(scope => <span key={scope} className="omni-faq__scope-item">
        <span>{scope === GENERAL_FAQ_SCOPE ? 'General' : scope.replace(/_/g,' ')}</span>
        <button type="button" className="omni-faq__icon" aria-label={(t('Remove') + ' ')+scope} disabled={!canEdit}
          onClick={() => {setScopes(scopes.filter(x => x !== scope));setFeedback('');}}>
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </span>)}
      {scopes.length === 0 && <span>{t('No scope assigned')}</span>}
    </div>}
    <form onSubmit={event => { event.preventDefault(); add(); }} className="omni-faq__actions">
      <input aria-label={t('New scope')} placeholder={t('General, Summer, 2027 Campaign…')} value={input} onChange={event=>setInput(event.target.value)}
        maxLength={64} disabled={!canEdit} />
      <button type="submit" disabled={!canEdit||!input.trim()}>{t('Add')}</button>
      <button type="button" disabled={!canEdit||scopes?.includes(GENERAL_FAQ_SCOPE)} onClick={()=>{if(scopes){setScopes([...scopes,GENERAL_FAQ_SCOPE]);setFeedback('');}}}>General</button>
    </form>
    <div><button type="button" className="omni-faq__primary" disabled={!canEdit} onClick={()=>void save()}>{saving?t('Saving…'):t('Save scope')}</button></div>
    {error && <p role="alert">{error}</p>}
    {feedback && <p role="status">{feedback}</p>}
  </section>;
}

export default defineFrontComponent({
  universalIdentifier: IDS.FRONT_FAQ_SCOPE_EDITOR,
  name: 'faq-scope-editor',
  description: 'Free-form scope tag editor for the current FAQ.',
  component: FaqScopeEditor,
  widgetAvailability: { pageLayoutType: PageLayoutType.RECORD_PAGE, objectUniversalIdentifiers: [IDS.FAQ_OBJECT] },
});
