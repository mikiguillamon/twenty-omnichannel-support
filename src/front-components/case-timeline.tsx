import { useWorkspaceAppearance, WorkspaceAppearanceBoundary } from '../ui/workspace-appearance-context.tsx';
import { workspaceAccentStyles } from '../lib/workspace-appearance.ts';
import { useEffect, useId, useRef, useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent, PageLayoutType } from 'twenty-sdk/define';
import { t, useSelectedRecordIds, useColorScheme, useLocale } from 'twenty-sdk/front-component';
import { IDS } from '../constants/ids.ts';
import { replyLinkFor, replyUnavailableReason } from '../lib/reply-link.ts';
import type { ReplyCase, ReplyIdentity, ReplyAlias } from '../lib/reply-link.ts';
import {
  conversationMessageKind, decideConversationProposal, loadConversationMessages, mergeConversationMessages,
  PROPOSAL_BODY_LIMIT, proposalDecisionError, type ConversationMessage, type ProposalStatus,
} from '../lib/conversation-thread.ts';
import { conversationThreadStyles } from '../ui/conversation-thread.styles.ts';

function unwrapRecord<T>(response: unknown, name: string): T | null {
  if (!response || typeof response !== 'object') return null;
  const root = response as Record<string, unknown>;
  const data = root.data && typeof root.data === 'object' ? root.data as Record<string, unknown> : root;
  const record = data[name] ?? data.record;
  return record && typeof record === 'object' && !Array.isArray(record) ? record as T : null;
}

const deliveryLabels: Record<string, string> = {
  RECEIVED: 'Recibido', PENDING: 'Pending send', SENT: 'Sent', DELIVERED: 'Delivered', FAILED: 'Failed to send',
};
const replyLabels = { EMAIL: 'Email', WHATSAPP: 'WhatsApp', PHONE: 'Call', TELEGRAM: 'Telegram', INSTAGRAM: 'Instagram' };

type DecisionProps = {
  message: ConversationMessage;
  onDecide: (status: ProposalStatus, text: string) => void;
};

function ProposalEditor({ message, onDecide }: DecisionProps) {
  const inputId = useId();
  const submitLock = useRef(false);
  const [value, setValue] = useState(message.draftBody ?? '');
  const [busy, setBusy] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [error, setError] = useState('');

  async function submit(confirmed: boolean) {
    const text = value;
    if (submitLock.current || (confirmed && !text.trim())) return;
    submitLock.current = true;
    setBusy(true);
    setError('');
    try {
      const status = await decideConversationProposal(new RestApiClient(), message.id, confirmed, text);
      onDecide(status, text);
    } catch (cause) {
      setError(proposalDecisionError(cause));
    } finally {
      submitLock.current = false;
      setBusy(false);
    }
  }

  return <div className="omni-thread-editor" aria-busy={busy}>
    <label htmlFor={inputId}>{t('Suggested reply')}</label>
    <textarea id={inputId} rows={4} value={value} maxLength={PROPOSAL_BODY_LIMIT}
      disabled={busy || discard} onChange={event => setValue(event.target.value)} />
    {discard ? <>
      <p className="omni-thread-hint">{t('n8n will receive the discard decision and continue without the suggested reply text.')}</p>
      <div className="omni-thread-actions">
        <button type="button" className="omni-thread-button" data-tone="danger" disabled={busy} onClick={() => void submit(false)}>{t('Confirm discard')}</button>
        <button type="button" className="omni-thread-button" disabled={busy} onClick={() => { setDiscard(false); setError(''); }}>{t('Back')}</button>
      </div>
    </> : <div className="omni-thread-actions">
      <button type="button" className="omni-thread-button" data-tone="primary" disabled={busy || !value.trim()} onClick={() => void submit(true)}>{t('Send')}</button>
      <button type="button" className="omni-thread-button" disabled={busy} onClick={() => { setDiscard(true); setError(''); }}>{t('Discard')}</button>
    </div>}
    {busy && <p className="omni-thread-hint" role="status">{t('Recording decision…')}</p>}
    {error && <p className="omni-thread-error" role="alert">{error}</p>}
  </div>;
}

function ThreadMessage({ message, onDecide }: DecisionProps) {
  const dateLabel = new Intl.DateTimeFormat(useLocale(), { dateStyle: 'medium', timeStyle: 'short' });
  const kind = conversationMessageKind(message);
  const sender = message.senderType === 'BOT' ? t('Bot') : message.senderType === 'AGENT' ? t('Agent')
    : message.senderType === 'CUSTOMER' || kind === 'inbound' ? t('Customer')
    : kind === 'outbound' ? t('Operator') : t('Unknown sender');
  const occurred = message.occurredAt ? new Date(message.occurredAt) : null;
  const validDate = occurred && Number.isFinite(occurred.getTime());
  const proposal = message.proposalStatus;
  const delivery = message.deliveryStatus;
  const directionLabel = kind === 'inbound' ? t('Inbound') : kind === 'outbound' ? t('Outbound') : t('No address');
  const recording = message.callRecording?.primaryLinkUrl;
  const content = message.body || message.draftBody;

  return <li className="omni-thread-message" data-kind={kind}>
    <header className="omni-thread-meta">
      <strong>{sender}</strong>
      {proposal === 'PENDING' && <span className="omni-thread-tag">{t('Needs review')}</span>}
      {proposal === 'CONFIRMED' && <span className="omni-thread-tag">{t('Accepted by n8n')}</span>}
      {proposal === 'DISCARDED' && <span className="omni-thread-tag">{t('Discarded')}</span>}
      {kind === 'draft' && <span className="omni-thread-tag">{t('Draft')}</span>}
      {!proposal && kind !== 'draft' && <span className="omni-thread-direction" data-failed={delivery === 'FAILED' ? 'true' : undefined}>
        {delivery && Object.hasOwn(deliveryLabels, delivery) ? t(deliveryLabels[delivery]) : directionLabel}
      </span>}
    </header>
    {proposal === 'PENDING' ? <ProposalEditor message={message} onDecide={onDecide} /> :
      proposal !== 'DISCARDED' && <p className="omni-thread-text">{content || t('No content')}</p>}
    {(message.callTranscription || recording?.startsWith('https://')) && <div className="omni-thread-media">
      {message.callTranscription && <details><summary>{t('View transcript')}</summary><p className="omni-thread-text">{message.callTranscription}</p></details>}
      {recording?.startsWith('https://') && <>
        <audio controls preload="none" src={recording} aria-label={t('Call recording')} />
        <a href={recording} target="_blank" rel="noreferrer noopener">{t('Open recording')}</a>
      </>}
    </div>}
    {validDate && <time className="omni-thread-time" dateTime={occurred.toISOString()}>{dateLabel.format(occurred)}</time>}
  </li>;
}

function CaseTimeline() {
  const [caseId] = useSelectedRecordIds();
  return <ConversationThread caseId={caseId} />;
}

type ConversationThreadProps = { caseId: string | undefined; popup?: boolean };

export function ConversationThread({ caseId, popup }: ConversationThreadProps) {
  return <WorkspaceAppearanceBoundary><SelectedCaseTimeline key={caseId} caseId={caseId} popup={popup} /></WorkspaceAppearanceBoundary>;
}

function SelectedCaseTimeline({ caseId, popup = false }: ConversationThreadProps) {
  const colorScheme = useColorScheme();
  const accent = useWorkspaceAppearance()?.theme?.accent;
  const colors = accent ? workspaceAccentStyles(accent, colorScheme === 'dark' ? '#242B38' : '#FFFFFF') : undefined;
  const [items, setItems] = useState<ConversationMessage[]>([]);
  const [loading, setLoading] = useState(Boolean(caseId));
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [olderError, setOlderError] = useState('');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [replyCase, setReplyCase] = useState<ReplyCase | null>(null);
  const [replyIdentity, setReplyIdentity] = useState<ReplyIdentity | null>(null);
  const [replyAliases, setReplyAliases] = useState<ReplyAlias[]>([]);
  const [replyLoading, setReplyLoading] = useState(Boolean(caseId));
  const [replyError, setReplyError] = useState('');

  useEffect(() => {
    if (!caseId) return;
    let active = true;
    setLoading(true);
    setError('');
    setOlderError('');
    void loadConversationMessages(new RestApiClient(), caseId).then(({ records, nextCursor }) => {
      if (!active) return;
      setItems(mergeConversationMessages(records, []));
      setNextCursor(nextCursor);
    }).catch(() => {
      if (active) setError(t('Could not load messages. Refresh the history or check your Twenty permissions.'));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [caseId, revision]);

  async function loadOlder() {
    if (!caseId || !nextCursor || loading || loadingOlder) return;
    setLoadingOlder(true);
    setOlderError('');
    try {
      const page = await loadConversationMessages(new RestApiClient(), caseId, nextCursor);
      if (page.nextCursor === nextCursor) throw new Error('REST_CURSOR_LOOP');
      setItems(current => mergeConversationMessages(current, page.records));
      setNextCursor(page.nextCursor);
    } catch {
      setOlderError(t('Could not load earlier messages. Try again.'));
    } finally {
      setLoadingOlder(false);
    }
  }

  useEffect(() => {
    if (!caseId) return;
    let active = true;
    setReplyCase(null);
    setReplyIdentity(null);
    setReplyAliases([]);
    setReplyError('');
    setReplyLoading(true);
    const api = new RestApiClient();
    void (async () => {
      try {
        const caseResponse = await api.get('/rest/supportCases/' + encodeURIComponent(caseId));
        const record = unwrapRecord<ReplyCase>(caseResponse, 'supportCase');
        if (!active) return;
        if (!record) throw new Error('CASE_UNAVAILABLE');
        setReplyCase(record);
        if (!record.externalIdentityId || replyLinkFor(record)) return;
        const identityResponse = await api.get('/rest/supportExternalIdentities/' + encodeURIComponent(record.externalIdentityId));
        if (!active) return;
        setReplyIdentity(unwrapRecord<ReplyIdentity>(identityResponse, 'supportExternalIdentity'));
        if (record.channel !== 'WHATSAPP') return;
        const aliases = await api.get<{ data?: { supportIdentityAliases?: ReplyAlias[] }; pageInfo?: { hasNextPage?: boolean } }>(
          '/rest/supportIdentityAliases', {
            query: { filter: 'externalIdentityId[eq]:' + JSON.stringify(record.externalIdentityId), limit: 60, depth: 0 },
          },
        );
        if (!Array.isArray(aliases.data?.supportIdentityAliases) || aliases.pageInfo?.hasNextPage) {
          throw new Error('ALIASES_UNAVAILABLE');
        }
        if (active) setReplyAliases(aliases.data.supportIdentityAliases);
      } catch {
        if (active) setReplyError(t('Could not verify the conversation recipient.'));
      } finally {
        if (active) setReplyLoading(false);
      }
    })();
    return () => { active = false; };
  }, [caseId, revision]);

  const canResolveReply = replyCase && (replyCase.channel !== 'WHATSAPP' || (!replyLoading && !replyError));
  const reply = canResolveReply ? replyLinkFor(replyCase, replyIdentity, replyAliases) : null;

  return (
    <section className="omni-thread" style={colors ? {
      ['--thread-accent' as string]: colors.ink, ['--thread-action' as string]: colors.accent,
      ['--thread-action-text' as string]: colors.onAccent, ['--thread-out' as string]: colors.subtle,
      ['--thread-out-line' as string]: colors.subtle, accentColor: colors.accent,
    } : undefined} data-scheme={colorScheme} data-popup={popup ? 'true' : undefined} aria-label={t('Conversation history')}>
      <style>{conversationThreadStyles}</style>
      <div className="omni-thread-toolbar">
        <h2>{t('History')}</h2>
        {caseId && <button type="button" className="omni-thread-button" disabled={loading || loadingOlder}
          onClick={() => setRevision(current => current + 1)}>{t('Refresh')}</button>}
      </div>
      <div className="omni-thread-history" tabIndex={popup ? 0 : undefined}
        role={popup ? 'region' : undefined} aria-label={popup ? t('Messages') : undefined}>
        <div className="omni-thread-history-content">
          {!caseId && <p className="omni-thread-hint omni-thread-state">{t('Open a conversation to view its history.')}</p>}
          {loading && <p className="omni-thread-hint omni-thread-state" role="status">{t('Loading messages…')}</p>}
          {error && <p className="omni-thread-error omni-thread-state" role="alert">{error}</p>}
          {!loading && !error && caseId && items.length === 0 && <p className="omni-thread-hint omni-thread-state">{t('No messages yet.')}</p>}
          {nextCursor && !loading && <div className="omni-thread-older">
            <button type="button" className="omni-thread-button" disabled={loadingOlder} onClick={() => void loadOlder()}>
              {loadingOlder ? t('Loading…') : t('Load earlier messages')}
            </button>
            {olderError && <p className="omni-thread-error" role="alert">{olderError}</p>}
          </div>}
          {items.length > 0 && <ol className="omni-thread-list" role="list">{items.map(message => <ThreadMessage key={message.id} message={message}
            onDecide={(proposalStatus, text) => setItems(current => current.map(item => item.id === message.id ? {
              ...item, proposalStatus, ...(proposalStatus === 'CONFIRMED' ? { draftBody: text } : {}),
            } : item))} />)}</ol>}
        </div>
      </div>
      {caseId && <footer className="omni-thread-footer">
        {reply ? <>
          <small>{reply.destination}</small>
          <a className="omni-thread-button" data-tone={popup ? 'primary' : undefined} href={reply.href} target={reply.newTab ? '_blank' : undefined}
            rel={reply.newTab ? 'noopener noreferrer' : undefined}>{t('Reply ·') + ' '}{t(replyLabels[reply.channel])}</a>
        </> : <small role={replyError ? 'alert' : undefined}>{replyLoading ? t('Looking up the recipient…') : replyError || replyUnavailableReason(replyCase?.channel)}</small>}
      </footer>}
    </section>
  );
}

export default defineFrontComponent({
  universalIdentifier: IDS.FRONT_CASE_TIMELINE,
  name: 'case-timeline',
  description: 'Message history and suggested reply review for the conversation.',
  component: CaseTimeline,
  widgetAvailability: { pageLayoutType: PageLayoutType.RECORD_PAGE, objectUniversalIdentifiers: [IDS.CASE_OBJECT] },
});
