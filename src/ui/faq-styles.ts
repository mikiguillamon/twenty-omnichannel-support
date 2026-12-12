import type { CSSProperties } from 'react';
import { workspaceAccentStyles } from '../lib/workspace-appearance.ts';
import { surface } from './surface-tokens.ts';

export function faqColors(dark: boolean, accent = '#485BFA'): CSSProperties {
  const panel = dark ? '#252B34' : '#FFFFFF';
  const colors = workspaceAccentStyles(accent, panel);
  return {
    colorScheme: dark ? 'dark' : 'light',
    accentColor: colors.accent,
    '--faq-panel': panel,
    '--faq-bg': dark ? '#1A2028' : '#F9FAFC',
    '--faq-fg': dark ? '#F1F5F9' : '#20252D',
    '--faq-switch': dark ? '#63748B' : '#748399',
    '--faq-muted': dark ? '#B5C0D0' : '#576577',
    '--faq-border': dark ? '#465162' : '#DEE3EB',
    '--faq-error': dark ? '#FFB0B0' : '#B42318',
    '--faq-action': colors.accent,
    '--faq-on-action': colors.onAccent,
    '--faq-accent': colors.ink,
    '--faq-selected': colors.subtle,
  } as CSSProperties;
}

export const faqStyles = `
.omni-faq {
  --faq-control: ${surface.controlHeight}px;
  display: flex; flex-direction: column; min-width: 0; gap: ${surface.gap}px;
  color: var(--faq-fg); font: inherit; font-size: 13px; line-height: 1.5;
  overflow-wrap: anywhere; font-variant-numeric: tabular-nums;
}
.omni-faq, .omni-faq * { box-sizing: border-box; }
.omni-faq :where(h2,h3,p) { margin: 0; }
.omni-faq :where(h2,h3) { font-size: 16px; letter-spacing: -.015em; line-height: 1.3; font-weight: 650; }
.omni-faq :where(p,small) { color: var(--faq-muted); }
.omni-faq small { font-size: 12px; }
.omni-faq [role="alert"] { color: var(--faq-error); }
.omni-faq :where(button,select,input:not([type="checkbox"]),textarea) {
  min-width: 0; max-width: 100%; min-height: var(--faq-control); font: inherit; font-size: 13px;
  color: var(--faq-fg); background: var(--faq-panel); border: 1px solid var(--faq-border);
  border-radius: ${surface.controlRadius}px; padding: ${surface.fieldPadding}; line-height: 1.35;
}
.omni-faq :where(select,input:not([type="checkbox"]),textarea) { width: 100%; font-weight: 400; caret-color: var(--faq-accent); }
.omni-faq :where(input,textarea)::placeholder { color: var(--faq-muted); opacity: 1; }
/* WebKit ignores min-height on a native single-select. */
.omni-faq select { height: var(--faq-control); text-overflow: ellipsis; }
.omni-faq textarea { resize: vertical; line-height: 1.5; font-size: 14px; }
.omni-faq button {
  cursor: pointer; font-weight: 550; padding: ${surface.buttonPadding}; overflow-wrap: anywhere;
}
.omni-faq :is(button,input,select,textarea):focus-visible { outline: 2px solid var(--faq-accent); outline-offset: 2px; }
.omni-faq :is(:disabled,[aria-disabled="true"]) { opacity: .56; cursor: default; }
.omni-faq button:enabled:not([aria-disabled="true"]):hover { background-color: var(--faq-selected); }
.omni-faq button.omni-faq__primary { color: var(--faq-on-action); background: var(--faq-action); border-color: transparent; }
.omni-faq button.omni-faq__primary:enabled:hover { background-color: var(--faq-action); filter: brightness(1.08); }
.omni-faq button.omni-faq__icon {
  padding: 0; display: inline-grid; place-items: center; width: var(--faq-control);
  background: transparent; color: var(--faq-muted); border-color: transparent; flex: none;
}
.omni-faq__row, .omni-faq__actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; min-width: 0; }
.omni-faq__row { justify-content: space-between; gap: ${surface.gap}px; }
.omni-faq__panel { padding: 16px; border: 1px solid var(--faq-border); background: var(--faq-panel); border-radius: ${surface.panelRadius}px; }
.omni-faq__manager { padding: ${surface.pagePadding}; background: var(--faq-bg); min-height: 100%; }
.omni-admin__content .omni-faq__manager { padding: 0; background: transparent; }
.omni-faq__manager > header h2 { font-size: 22px; letter-spacing: -.025em; margin-bottom: 4px; }
.omni-faq__tabs { display: flex; gap: 8px; border-bottom: 1px solid var(--faq-border); }
.omni-faq__tabs button {
  border: 0; border-radius: 0; background: transparent; padding: 8px 4px;
  color: var(--faq-muted); border-bottom: 2px solid transparent;
}
.omni-faq__row button[aria-pressed="true"], .omni-faq button.omni-faq__reply { color: var(--faq-accent); background: var(--faq-selected); border-color: transparent; }
.omni-faq button.omni-faq__reply:enabled:hover { border-color: currentColor; }
.omni-faq__tabs button[aria-pressed="true"] { border-color: currentColor; color: var(--faq-accent); }
.omni-faq__tabs span { margin-inline-start: 4px; font-size: 12px; font-weight: 650; }
.omni-faq__search, .omni-faq__list { container: omni-faq / inline-size; min-width: 0; }
.omni-faq__filters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.omni-faq__filters input { grid-column: 1 / -1; }
@container omni-faq (width < 340px) { .omni-faq__filters { grid-template-columns: minmax(0,1fr); } }
@container omni-faq (340px <= width < 400px) { .omni-faq__filters select { padding-inline: 6px; font-size: 12px; } }
@container omni-faq (width >= 600px) { .omni-faq__filters { grid-template-columns: repeat(3, minmax(0,1fr)); } }
@container omni-faq (width >= 800px) {
  .omni-faq__filters { grid-template-columns: repeat(4, minmax(0,1fr)); }
  .omni-faq__filters input { grid-column: span 2; }
}
@container omni-faq (width >= 1600px) { .omni-faq__filters { grid-template-columns: repeat(8, minmax(0,1fr)); } }
.omni-faq__group { margin-top: 8px; }
.omni-faq__group h3 { margin-bottom: 8px; }
.omni-faq__list { padding: 0; }
.omni-faq__list article {
  display: grid; align-items: start; grid-template-columns: minmax(0,1fr) auto; gap: 12px 20px; padding: 16px;
}
.omni-faq__list article + article { border-top: 1px solid var(--faq-border); }
.omni-faq__list article > .omni-faq__actions { justify-self: end; gap: 4px; }
.omni-faq__list[data-compact="true"] article { padding-block: 8px; gap: 8px 16px; }
.omni-faq__list strong { font-size: 14px; font-weight: 620; }
.omni-faq__answer { white-space: pre-wrap; margin-top: 4px; max-width: 78ch; }
.omni-faq__answer[data-folded="true"] { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.omni-faq__list[data-compact="true"] .omni-faq__answer[data-folded="true"] { -webkit-line-clamp: 1; }
.omni-faq__meta { margin-top: 8px; color: var(--faq-muted); font-size: 12px; gap: 4px 8px; }
.omni-faq__meta button, .omni-faq button.omni-faq__more {
  min-height: 26px; padding: 2px 6px; border-radius: 6px; font-size: 12px;
}
.omni-faq button.omni-faq__more { color: var(--faq-accent); background: transparent; border: 0; padding-inline: 0; }
.omni-faq button[role="switch"] {
  position: relative; display: inline-flex; gap: 8px; align-items: center; background: transparent;
  border: 0; color: var(--faq-muted); font-size: 12px; padding: 4px;
}
.omni-faq button[role="switch"]::before {
  content: ""; flex: none; width: 36px; height: 20px; border-radius: 20px; background: var(--faq-switch);
}
.omni-faq button[role="switch"][aria-checked="true"]::before { background: var(--faq-action); }
.omni-faq button[role="switch"]::after {
  content: ""; position: absolute; inset-inline-start: 6px; width: 16px; height: 16px;
  border-radius: 50%; background: white; box-shadow: 0 1px 3px #0003;
}
.omni-faq button[role="switch"][aria-checked="true"]::after { inset-inline-start: 22px; background: var(--faq-on-action); }
@media (prefers-reduced-motion: no-preference) {
  .omni-faq button[role="switch"]::after { transition: inset-inline-start 150ms ease-out; }
}
.omni-faq__pending article { grid-template-columns: minmax(52px,auto) minmax(0,1fr) auto; align-items: center; }
.omni-faq__pending article .omni-faq__actions { gap: 8px; }
.omni-faq__count { display: grid; justify-items: center; }
.omni-faq__count strong { font-size: 20px; line-height: 1.2; }
@container omni-faq (width < 580px) {
  .omni-faq__list article { padding: 12px; gap: 8px 12px; grid-template-columns: minmax(0,1fr); }
  .omni-faq__pending article { grid-template-columns: minmax(44px, 20%) minmax(0,1fr); }
  .omni-faq__pending article .omni-faq__actions { grid-column: 1 / -1; }
}
.omni-faq__editor, .omni-faq__scope { padding: 16px; }
.omni-faq__editor header { align-items: start; flex-wrap: nowrap; padding-bottom: 12px; border-bottom: 1px solid var(--faq-border); }
.omni-faq__editor header p, .omni-faq__scope p { margin-top: 4px; max-width: 72ch; }
.omni-faq__form { display: grid; grid-template-columns: minmax(0,1fr); gap: 16px; }
.omni-faq__form label, .omni-faq__sort { display: grid; gap: 4px; min-width: 0; font-size: 13px; font-weight: 550; }
.omni-faq__form .omni-faq__actions label { display: inline-flex; align-items: center; gap: 8px; min-height: 28px; }
.omni-faq__form input[type="checkbox"] { margin: 0; width: 16px; height: 16px; }
.omni-faq__form .omni-faq__actions:last-child { padding-top: 12px; border-top: 1px solid var(--faq-border); justify-content: flex-end; }
.omni-faq__overlay {
  position: fixed; inset: 0; z-index: 100; display: flex; padding: ${surface.pagePadding};
  overflow-y: auto; overscroll-behavior: contain; background: #0008;
}
.omni-faq__overlay [role="dialog"] { width: min(100%,560px); margin: auto; min-width: 0; padding: clamp(16px,3vw,24px); }
.omni-faq__overlay p { margin: 4px 0 16px; }
.omni-faq__scope form input { flex: 1 1 228px; }
.omni-faq__scope-item {
  display: inline-flex; align-items: center; gap: 4px; max-width: 100%; padding-inline: 10px 0;
  background: var(--faq-bg); border: 1px solid var(--faq-border); border-radius: ${surface.controlRadius}px;
}
.omni-faq .omni-faq__scope-item .omni-faq__icon { min-height: 30px; width: 30px; }
@media (pointer:coarse) {
  .omni-faq { --faq-control: 40px; }
  .omni-faq__meta button, .omni-faq button.omni-faq__more { min-height: 36px; }
}
`;
