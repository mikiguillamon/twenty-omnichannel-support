import { surface } from './surface-tokens.ts';

// Both pages also mount directly in Twenty, outside the administration frame.
export const channelStyles = `
.omni-channels {
  --channel-line: var(--omni-line, #dce3ed);
  --channel-surface: var(--omni-surface, #fff);
  --channel-muted: var(--omni-muted, #526079);
  --channel-focus: var(--omni-focus, #4354cb);
  --channel-height: ${surface.controlHeight}px;
  color: var(--omni-ink, #172033);
  background: var(--omni-canvas, #f4f6f9);
  color-scheme: light;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: ${surface.sectionGap}px;
  align-content: start;
  min-height: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: ${surface.pagePadding};
  font-size: 13px;
  line-height: 1.5;
  overflow-wrap: anywhere;
  container: omni-channels / inline-size;
}
.omni-channels[data-theme='dark'] {
  --channel-line: var(--omni-line, #46536a);
  --channel-surface: var(--omni-surface, #252d38);
  --channel-muted: var(--omni-muted, #bcc8d9);
  --channel-focus: var(--omni-focus, #b8b5ff);
  color: var(--omni-ink, #f2f5fb);
  background: var(--omni-canvas, #1b222b);
  color-scheme: dark;
}
.omni-admin__content .omni-channels { padding: 0; }
.omni-channels :where(input, select, button, fieldset, section, article, label) {
  box-sizing: border-box; min-width: 0; max-width: 100%;
}
.omni-channels h1 { font-size: 22px; font-weight: 650; line-height: 1.3; margin: 0; letter-spacing: -.02em; }
.omni-admin__content .omni-channels h1 { font-size: 20px; }
.omni-channels p { margin: 0; }
.omni-channels header p { margin-top: 4px; max-width: 80ch; }
.omni-channels__heading, .omni-channels__actions {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
}
.omni-channels__heading { justify-content: space-between; gap: ${surface.gap}px; }
.omni-channels__heading > div { flex: 1 1 160px; }
.omni-channels__heading strong, .omni-channels__panel > strong { font-size: 16px; font-weight: 650; }
.omni-channels label { display: block; font-weight: 550; }
.omni-channels input[type='checkbox'] { margin: 2px 0; flex: none; width: 16px; height: 16px; }
.omni-channels input[type='range'] { display: block; margin: 4px 0 0; }
.omni-channels :is(button, select, input:not([type='checkbox'], [type='range'])) {
  min-height: var(--channel-height);
  background: var(--channel-surface);
  border: 1px solid var(--channel-line);
  border-radius: ${surface.controlRadius}px;
  color: inherit;
  font: inherit;
  font-size: 13px;
  font-weight: 400;
  text-overflow: ellipsis;
  line-height: 1.35;
  padding: ${surface.fieldPadding};
}
.omni-channels label :is(select, input:not([type='checkbox'], [type='range'])) {
  display: block; width: 100%; margin-top: 4px;
}
.omni-channels input::placeholder { color: var(--channel-muted); opacity: 1; }
.omni-channels select { height: var(--channel-height); }
.omni-channels :is(button, select, summary) { cursor: pointer; }
.omni-channels button[type] { font-weight: 550; padding: ${surface.buttonPadding}; }
.omni-channels button:enabled:hover { filter: brightness(.94); }
.omni-channels :is(input, select, button):disabled { opacity: .58; cursor: not-allowed; }
.omni-channels :is(input, select, button, summary):focus-visible {
  outline: 2px solid var(--channel-focus); outline-offset: 2px;
}
.omni-channels__panel, .omni-channels__help {
  background: var(--channel-surface);
  border: 1px solid var(--channel-line);
  border-radius: ${surface.panelRadius}px;
  margin: 0;
  padding: 16px;
}
.omni-channels__panel { display: grid; grid-template-columns: minmax(0,1fr); gap: ${surface.gap}px; }
.omni-channels__fields { display: grid; align-items: end; grid-template-columns: repeat(auto-fit,minmax(min(100%, 200px),1fr)); gap: ${surface.gap}px; }
.omni-channels__summary {
  display: flex; flex-wrap: wrap; gap: 4px 16px; color: var(--channel-muted);
  font-variant-numeric: tabular-nums;
}
.omni-channels__filters { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 8px; }
.omni-channels__list {
  background: var(--channel-surface); border: 1px solid var(--channel-line);
  border-radius: ${surface.panelRadius}px;
}
.omni-channels__row {
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(264px, .7fr);
  gap: 8px 20px; align-items: center; padding: 16px;
}
.omni-channels__row + .omni-channels__row { border-top: 1px solid var(--channel-line); }
.omni-channels__row strong { font-size: 14px; font-weight: 600; }
.omni-channels__row section { grid-column: 1 / -1; }
.omni-channels__row > .omni-channels__actions { justify-content: end; }
.omni-channels__row label { font-weight: 400; }
.omni-channels__policy { max-width: 820px; }
.omni-channels__policy .omni-channels__actions { border-top: 1px solid var(--channel-line); padding-top: 16px; }
@container omni-channels (max-width: 820px) {
  .omni-channels__row { grid-template-columns: minmax(0,1fr) minmax(0,1fr); }
  .omni-channels__row > .omni-channels__actions { justify-content: start; grid-column: 1 / -1; }
}
@container omni-channels (max-width: 560px) {
  .omni-channels :where(section, header, label, details, fieldset) { --channel-height: 40px; }
  .omni-channels__row, .omni-channels__panel, .omni-channels__help { padding: 12px; }
  .omni-channels__row { grid-template-columns: minmax(0,1fr); }
  .omni-channels__summary strong { width: 100%; }
  .omni-channels__summary { gap: 4px 12px; }
  .omni-channels__filters { grid-template-columns: repeat(2, minmax(0,1fr)); }
  .omni-channels__filters input { grid-column: 1 / -1; }
  .omni-admin__content .omni-channels h1 { font-size: 18px; }
}
@container omni-channels (max-width: 320px) {
  .omni-channels__filters { grid-template-columns: minmax(0,1fr); }
  .omni-channels__actions > button { flex-grow: 1; }
}
`;
