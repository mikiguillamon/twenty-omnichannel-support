import { surface } from './surface-tokens.ts';

const stylesheet = `
.omni-inbox {
  --inbox-bg: #fff;
  --inbox-soft: #f7f8fb;
  --inbox-hover: #f3f4f8;
  --inbox-line: #e3e5ec;
  --inbox-text: #232631;
  --inbox-muted: #626779;
  --inbox-accent: #474ac1;
  --inbox-accent-bg: #eeefff;
  --inbox-good: #187150;
  --inbox-good-bg: #e6f5ed;
  --inbox-warn: #80521c;
  --inbox-warn-bg: #fff1d9;
  --inbox-error: #a13042;
  --inbox-error-bg: #fff2f3;
  --inbox-overlay: #181d30aa;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 100%;
  --inbox-gap: ${surface.gap}px;
  --inbox-control-height: ${surface.controlHeight}px;
  padding: ${surface.pagePadding};
  color: var(--inbox-text);
  background: var(--inbox-bg);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.45;
  overflow-wrap: anywhere;
  color-scheme: light;
}
.omni-inbox[data-theme="dark"] {
  --inbox-bg: #191b22;
  --inbox-soft: #21242d;
  --inbox-hover: #282c36;
  --inbox-line: #353a48;
  --inbox-text: #eff0f6;
  --inbox-muted: #b1b6c7;
  --inbox-accent: #b4baff;
  --inbox-accent-bg: #30335f;
  --inbox-good: #8ed5b3;
  --inbox-good-bg: #1b392f;
  --inbox-warn: #efc98e;
  --inbox-warn-bg: #403221;
  --inbox-error: #ffc0c8;
  --inbox-error-bg: #412a32;
  --inbox-overlay: #0b0e16bf;
  color-scheme: dark;
}
.omni-inbox :where(button, input, select, textarea) { font: inherit; color: inherit; min-width: 0; max-width: 100%; }
.omni-inbox :where(button, input, select, summary, a, textarea, [tabindex]):focus-visible {
  outline: 2px solid var(--inbox-accent); outline-offset: 2px;
}
.omni-inbox :where(h1, h2, p) { margin: 0; }
.omni-inbox :is(input, textarea) { caret-color: var(--inbox-accent); }
.omni-inbox ::selection { color: var(--inbox-action-text, #fff); background: var(--inbox-action, #474ac1); }
.omni-inbox__header,
.omni-inbox__heading, .omni-inbox__toolbar, .omni-inbox__actions,
.omni-inbox__controls, .omni-inbox__pager, .omni-inbox__thread-title {
  display: flex; align-items: center; flex-wrap: wrap; gap: 8px; min-width: 0;
}
.omni-inbox__header, .omni-inbox__pager, .omni-inbox__thread-title { justify-content: space-between; }
.omni-inbox__header { gap: var(--inbox-gap) 20px; margin-bottom: ${surface.sectionGap}px; }
.omni-inbox__heading { gap: 8px 16px; }
.omni-inbox__heading h1 { font-size: 24px; line-height: 1.25; letter-spacing: -.025em; font-weight: 650; }
.omni-inbox__toolbar .omni-inbox__field {
  display: flex; align-items: center; gap: 8px; max-width: min(100%, 320px);
}
.omni-inbox__toolbar .omni-inbox__field > span { flex: none; }
.omni-inbox__toolbar .omni-inbox__select { flex: 1; }
.omni-inbox__control { display: inline-flex; align-items: center; gap: 8px; }
.omni-inbox__control, .omni-inbox__select, .omni-inbox__input {
  box-sizing: border-box; min-height: var(--inbox-control-height); border-radius: ${surface.controlRadius}px;
  border: 1px solid var(--inbox-line); background: var(--inbox-bg); padding: ${surface.fieldPadding};
  font-size: 13px; line-height: 18px;
}
.omni-inbox__control { justify-content: center; cursor: pointer; font-weight: 550; padding: ${surface.buttonPadding}; }
.omni-inbox__control svg, .omni-inbox__pill svg { flex: none; }
.omni-inbox a.omni-inbox__control { color: inherit; text-decoration: none; }
.omni-inbox__control:hover:not(:disabled) { background: var(--inbox-hover); }
.omni-inbox__control:is([aria-pressed="true"], [aria-expanded="true"]) {
  background: var(--inbox-accent-bg); color: var(--inbox-accent); border-color: currentColor;
}
.omni-inbox__control:disabled, .omni-inbox__select:disabled { opacity: .55; cursor: default; }
.omni-inbox__control:not([data-primary="true"]) > svg, .omni-inbox__pill:not([data-tone]) > svg {
  color: var(--inbox-icon, currentColor);
}
.omni-inbox__control[data-primary="true"] {
  color: var(--inbox-action-text, #fff); background: var(--inbox-action, #474ac1); border-color: var(--inbox-action, #474ac1);
}
.omni-inbox__control[data-primary="true"]:hover:not(:disabled) { background: var(--inbox-action, #36399e); filter: brightness(1.08); }
/* WebKit can reduce native selects to a single line when only min-height is set. */
.omni-inbox__select { height: var(--inbox-control-height); cursor: pointer; text-overflow: ellipsis; }
.omni-inbox :is(.omni-inbox__input, .omni-inbox__select):focus { border-color: var(--inbox-accent); }
.omni-inbox__input::placeholder { color: var(--inbox-muted); }
.omni-inbox__filterbar {
  display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--inbox-gap);
  border-radius: ${surface.panelRadius}px;
  padding: 16px; margin-bottom: 16px; background: var(--inbox-soft);
}
.omni-inbox__controls { align-items: flex-end; }
.omni-inbox__field { display: grid; gap: 4px; min-width: 0; }
.omni-inbox__field > span { font-size: 12px; font-weight: 550; color: var(--inbox-muted); }
.omni-inbox__search { flex: 1 1 250px; min-width: 0; position: relative; display: block; }
.omni-inbox__search svg { position: absolute; inset-inline-start: 12px; top: 50%; transform: translateY(-50%); color: var(--inbox-muted); pointer-events: none; }
.omni-inbox__search input { width: 100%; padding-inline-start: 36px; }
.omni-inbox__filters {
  display: grid; align-items: end; grid-template-columns: repeat(auto-fit, minmax(min(160px, 100%), 1fr)); gap: var(--inbox-gap);
}
.omni-inbox__main-filters { grid-template-columns: repeat(3, minmax(0, 1fr)) auto; }
.omni-inbox__active-filters { border-top: 1px solid var(--inbox-line); padding-top: var(--inbox-gap); }
.omni-inbox__active-filters .omni-inbox__control { margin-inline-start: auto; }
.omni-inbox__view-editor {
  display: flex; align-items: flex-end; flex-wrap: wrap; gap: 8px;
  margin-bottom: 16px;
}
.omni-inbox__view-editor .omni-inbox__field { flex: 1 1 220px; max-width: 460px; }
.omni-inbox__note { color: var(--inbox-muted); font-size: 12px; }
.omni-inbox__notice { margin: 0 0 12px; color: var(--inbox-good); }
.omni-inbox__alert { background: var(--inbox-error-bg); color: var(--inbox-error); padding: 8px 12px; border-radius: ${surface.controlRadius}px; margin-bottom: 12px; }
.omni-inbox__background { container: omni-inbox / inline-size; min-inline-size: 0; margin: 0; padding: 0; border: 0; }
.omni-inbox__list {
  container: omni-list / inline-size;
  min-width: 0; border: 1px solid var(--inbox-line); border-radius: ${surface.panelRadius}px; overflow: hidden;
}
.omni-inbox__table-scroll { overflow: auto; max-height: 70dvh; scroll-padding-block: 48px 8px; }
.omni-inbox__table-scroll:focus-visible { outline: 2px solid var(--inbox-accent); outline-offset: -2px; }
.omni-inbox__table { width: 100%; border-collapse: separate; border-spacing: 0; text-align: start; }
.omni-inbox__table th {
  position: sticky; top: 0; z-index: 1;
  background: var(--inbox-soft); color: var(--inbox-muted); font-size: 12px; font-weight: 600; text-align: start;
}
.omni-inbox__table :where(th, td) { padding: var(--inbox-row-padding, 12px) var(--inbox-gap); border-bottom: 1px solid var(--inbox-line); vertical-align: top; }
.omni-inbox__table :where(th:first-child, td:first-child) { padding-inline-start: 16px; }
.omni-inbox__table :where(th:last-child, td:last-child) { padding-inline-end: 16px; text-align: end; }
.omni-inbox__table th:last-child { white-space: nowrap; text-align: end; }
.omni-inbox__table td.omni-inbox__col-extra, .omni-inbox__table td.omni-inbox__col-optional { line-height: 24px; }
.omni-inbox__table .omni-inbox__note { display: block; }
.omni-inbox__subject-details {
  display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; min-width: 0;
}
.omni-inbox__subject-details:not(:empty), .omni-inbox__channel .omni-inbox__note { margin-top: 4px; }
.omni-inbox[data-compact="true"] { --inbox-row-padding: 6px; }
.omni-inbox[data-compact="true"] :is(.omni-inbox__subject-details,.omni-inbox__channel .omni-inbox__note) { margin-top: 0; }
.omni-inbox__table tr[data-open="true"] td { background: var(--inbox-accent-bg); }
.omni-inbox__table tbody tr:hover td { background: var(--inbox-hover); }
.omni-inbox__table tr[data-open="true"]:hover td { background: var(--inbox-accent-bg); }
.omni-inbox__subject {
  display: block; width: fit-content; min-height: 24px; padding: 0;
  border: 0; background: transparent; text-align: start; cursor: pointer;
  color: var(--inbox-accent); font-size: 14px; line-height: 1.4;
}
.omni-inbox__subject strong {
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
  overflow: hidden; overflow-wrap: anywhere; font-weight: 620;
}
.omni-inbox__subject:is(:hover, :focus-visible) strong { text-decoration: underline; text-underline-offset: 3px; }
.omni-inbox[data-compact="true"] .omni-inbox__subject { font-size: 13px; }
.omni-inbox[data-compact="true"] .omni-inbox__subject strong { -webkit-line-clamp: 1; }
.omni-inbox[data-compact="true"] .omni-inbox__table .omni-inbox__note {
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 32cqi;
}
.omni-inbox__tags { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; }
.omni-inbox__tag-action { border: 1px solid var(--inbox-line); cursor: pointer; min-height: 24px; }
.omni-inbox__tag-action:hover { color: var(--inbox-accent); background: var(--inbox-accent-bg); }
.omni-inbox__primary-cell { width: 34%; }
.omni-inbox__time { white-space: nowrap; font-variant-numeric: tabular-nums; color: var(--inbox-muted); font-size: 12px; }
.omni-inbox__muted { color: var(--inbox-muted); }
.omni-inbox__pill {
  display: inline-flex; align-items: center; box-sizing: border-box; max-width: 100%; gap: 4px; overflow-wrap: anywhere;
  color: var(--inbox-muted); background: var(--inbox-soft); padding: 4px 8px;
  border-radius: 6px; font-size: 12px; font-weight: 550; line-height: 16px;
}
.omni-inbox__channel .omni-inbox__pill {
  padding-inline: 0; background: transparent; color: var(--inbox-text); overflow-wrap: normal;
}
.omni-inbox__active-filters .omni-inbox__tag-action { background: var(--inbox-bg); color: var(--inbox-accent); min-height: 32px; }
.omni-inbox__pill[data-tone="accent"] { background: var(--inbox-accent-bg); color: var(--inbox-accent); }
.omni-inbox__pill[data-tone="warn"] { background: var(--inbox-warn-bg); color: var(--inbox-warn); }
.omni-inbox__pill[data-tone="good"] { background: var(--inbox-good-bg); color: var(--inbox-good); }
.omni-inbox__state { min-height: 160px; padding: 24px; display: grid; align-content: center; justify-items: center; gap: 8px; text-align: center; }
.omni-inbox__state strong { font-size: 16px; }
.omni-inbox__skeleton { background: var(--inbox-soft); height: 10px; width: 80%; display: inline-block; border-radius: 4px; }
.omni-inbox__visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.omni-inbox__pager { padding: 12px 16px; color: var(--inbox-muted); font-size: 12px; font-variant-numeric: tabular-nums; }
.omni-inbox__overlay {
  position: fixed; inset: 0; z-index: 30; box-sizing: border-box;
  display: grid; grid-template-rows: minmax(0, 1fr); place-items: center;
  padding: 24px; background: var(--inbox-overlay);
}
.omni-inbox__detail {
  --inbox-detail-inset: 20px;
  width: min(100%, 800px); height: min(100%, 860px); min-width: 0;
  display: flex; flex-direction: column; overflow: hidden;
  background: var(--inbox-bg); border-radius: 16px; box-shadow: 0 20px 60px #11162645;
}
.omni-inbox__detail-header {
  display: flex; flex-direction: column; flex: none; max-height: 42%; box-sizing: border-box;
  padding: 16px var(--inbox-detail-inset) 12px; border-bottom: 1px solid var(--inbox-line);
}
.omni-inbox__thread-title { flex: none; align-items: flex-start; flex-wrap: nowrap; }
.omni-inbox__thread-title h2 {
  font-size: 20px; font-weight: 650; letter-spacing: -.02em; line-height: 1.25;
  max-height: 3lh; overflow-y: auto; margin-top: 4px;
}
.omni-inbox__thread-title .omni-inbox__control { flex: none; width: var(--inbox-control-height); padding: 0; }
.omni-inbox__detail-meta {
  display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; padding: 4px; margin-inline: -4px;
  min-height: 0; overflow-y: auto; overscroll-behavior: contain; scroll-padding-block: 8px;
}
.omni-inbox__detail-meta .omni-inbox__field { display: flex; align-items: center; gap: 8px; }
.omni-inbox__detail-meta .omni-inbox__field > span { flex-shrink: 0; }
.omni-inbox__detail-meta .omni-inbox__controls { margin-top: 4px; }
.omni-inbox__thread-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 12px; }
.omni-inbox__context { display: grid; gap: 8px; }
.omni-inbox__context summary { cursor: pointer; color: var(--inbox-accent); font-weight: 550; line-height: 24px; }
.omni-inbox__context :where(p, audio) { margin-top: 8px; max-width: min(100%, 72ch); line-height: 1.55; white-space: pre-wrap; }
@media (pointer: coarse) {
  .omni-inbox { --inbox-control-height: 40px; }
  .omni-inbox .omni-inbox__tag-action, .omni-inbox__subject { min-height: 32px; }
  .omni-inbox__subject { margin-block: -4px; }
  .omni-inbox__subject-details:not(:empty) { margin-top: 8px; }
  .omni-inbox[data-compact="true"] .omni-inbox__subject-details:not(:empty) { margin-top: 4px; }
}
@media (max-width: 560px), (max-height: 500px) {
  .omni-inbox__overlay { padding: 8px; }
  .omni-inbox__detail { --inbox-detail-inset: 12px; border-radius: ${surface.panelRadius}px; }
  .omni-inbox__detail-header { padding-block: 12px 8px; }
  .omni-inbox__thread-title h2 { font-size: 18px; }
  .omni-inbox__detail-meta .omni-inbox__field { display: grid; gap: 4px; flex: 1 1 140px; }
}
@media (max-height: 500px) {
  .omni-inbox__detail-header { padding-block: 8px 4px; }
  .omni-inbox__thread-title h2 { max-height: 1lh; }
}
@container omni-inbox (width < 1040px) {
  .omni-inbox__header { margin-bottom: 16px; }
  .omni-inbox__header:has(.omni-inbox__actions > :nth-child(2)) :is(.omni-inbox__heading, .omni-inbox__toolbar) {
    width: 100%; justify-content: space-between;
  }
}
@container omni-inbox (width < 760px) {
  .omni-inbox__heading, .omni-inbox__toolbar { width: 100%; justify-content: space-between; }
  .omni-inbox__toolbar .omni-inbox__field { flex: 1 1 140px; }
  .omni-inbox__toolbar:has(.omni-inbox__actions > :nth-child(2)) .omni-inbox__field { max-width: 100%; flex-basis: 100%; }
  .omni-inbox__toolbar .omni-inbox__actions:has(> :nth-child(2)) { flex: 1 1 auto; }
  .omni-inbox__toolbar .omni-inbox__actions:has(> :nth-child(2)) .omni-inbox__control { flex-grow: 1; }
  .omni-inbox__filterbar { padding: 12px; --inbox-gap: 8px; }
  .omni-inbox__filters { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .omni-inbox__main-filters { grid-template-columns: repeat(3, minmax(0, 1fr)) auto; }
}
@container omni-inbox (width < 600px) {
  .omni-inbox__header, .omni-inbox__filterbar { margin-bottom: 12px; }
  .omni-inbox__heading { gap: 8px; }
  .omni-inbox__heading h1 { font-size: 22px; }
  .omni-inbox__control, .omni-inbox__select { padding-inline: 8px; gap: 4px; }
  .omni-inbox__filterbar .omni-inbox__controls, .omni-inbox__filters { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); }
  .omni-inbox__search { grid-column: 1 / -1; }
  .omni-inbox__toolbar .omni-inbox__field { max-width: 100%; }
  .omni-inbox__toolbar .omni-inbox__actions:has(> :nth-child(2)) { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); }
  .omni-inbox__actions .omni-inbox__note { grid-column: 1 / -1; }
  .omni-inbox__view-editor .omni-inbox__control { flex-grow: 1; }
}
@container omni-inbox (width < 290px) {
  .omni-inbox__filterbar .omni-inbox__controls, .omni-inbox__filters { grid-template-columns: minmax(0, 1fr); }
}
@container omni-list (width < 1040px) {
  .omni-inbox__table { --inbox-gap: 8px; }
  .omni-inbox__primary-cell { width: 30%; }
}
@container omni-list (width <= 780px) {
  .omni-inbox__col-extra { display: none; }
  .omni-inbox__primary-cell { width: 42%; }
}
@container omni-list (width < 600px) {
  .omni-inbox__table-scroll { scroll-padding-block: 8px; }
  .omni-inbox__table, .omni-inbox__table tbody { display: block; }
  .omni-inbox__table thead { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
  .omni-inbox__table tbody tr {
    display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 0 8px; padding: var(--inbox-row-padding, 12px) 12px; border-bottom: 1px solid var(--inbox-line);
  }
  .omni-inbox__table tbody tr:is(:hover, [data-open="true"]) { background: var(--inbox-hover); }
  .omni-inbox__table tbody tr td { padding: 0; border: 0; }
  .omni-inbox__table .omni-inbox__primary-cell { grid-column: 1 / -1; width: 100%; margin-bottom: 8px; }
  .omni-inbox__table .omni-inbox__channel { grid-row: span 2; }
  .omni-inbox__status { text-align: end; }
  .omni-inbox[data-compact="true"] .omni-inbox__table .omni-inbox__note { max-width: 100%; }
  .omni-inbox__pager { padding: 12px; }
}
`;

export function ConversationInboxStyles() {
  return <style>{stylesheet}</style>;
}
