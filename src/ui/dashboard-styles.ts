import { surface } from './surface-tokens.ts';
import { GRID_COLUMNS } from '../lib/dashboard-model.ts';
import { POSITIONED_CANVAS_MIN_WIDTH, GRID_GAP, GRID_ROW_HEIGHT } from '../lib/dashboard-canvas.ts';

export const dashboardStyles = `
.omni-dashboard {
  container: omni-dashboard / inline-size;
  --omni-hover: color-mix(in srgb, var(--omni-accent) 7%, transparent);
  --omni-hover-strong: color-mix(in srgb, var(--omni-accent) 14%, transparent);
  --omni-control-height: ${surface.controlHeight}px;
  --omni-panel-radius: ${surface.panelRadius}px;
  --omni-control-radius: ${surface.controlRadius}px;
  box-sizing: border-box; font-size: 13px; line-height: 1.4; overflow-wrap: anywhere;
}
.omni-dashboard *, .omni-dashboard *::before, .omni-dashboard *::after { box-sizing: border-box; }
.omni-dashboard :where(button, select, input, textarea, label, details, fieldset, section) { min-width: 0; }
.omni-dashboard :where(input,textarea) { caret-color: var(--omni-accent); }
.omni-dashboard :where(input[type=checkbox],input[type=radio]) {
  flex: none; width: 16px; height: 16px; margin: 0; cursor: pointer; accent-color: var(--omni-accent);
}
.omni-dashboard :where(select,summary,button) { font-family: inherit; }
.omni-dashboard select { height: var(--omni-control-height); }
.omni-dashboard select:enabled { cursor: pointer !important; }
.omni-dashboard textarea { resize: vertical; }
.omni-dashboard ::selection { background: color-mix(in srgb,var(--omni-accent) 22%, transparent); }
.omni-dashboard :is(button,input,select,textarea,summary,a):focus-visible {
  outline: 2px solid var(--omni-accent); outline-offset: 2px;
}
.omni-dashboard :is(button, input, select):disabled { cursor: default !important; opacity: .58; }
.omni-dashboard :is(button, a) { overflow-wrap: anywhere; }
.omni-dashboard__icon { display: block; flex-shrink: 0; }
.omni-dashboard__toolbar, .omni-dashboard__context, .omni-dashboard__tools,
.omni-dashboard__options, .omni-dashboard__option-actions, .omni-dashboard__exploration-fields {
  display: flex; align-items: center; flex-wrap: wrap; gap: 8px; min-width: 0;
}
.omni-dashboard__toolbar { justify-content: space-between; gap: 12px 20px; margin-block-end: 4px; }
.omni-dashboard__toolbar h1, .omni-dashboard__editor-heading h2 {
  margin: 0; font-size: 24px; font-weight: 650; letter-spacing: -.025em; line-height: 1.25;
}
.omni-dashboard__title { min-width: 0; display: flex; align-items: center; gap: 0 12px; flex-wrap: wrap; }
.omni-dashboard__title p { max-width: 72ch; flex-basis: 100%; }
.omni-dashboard__title [role=status] { font-weight: 450; }
.omni-dashboard__tools:empty { display: none; }
.omni-dashboard__context { max-width: 100%; }
.omni-dashboard__toolbar[data-studio='true'] .omni-dashboard__context,
.omni-dashboard__context:has(.omni-dashboard__date,.omni-dashboard__exploration) { flex: 1 0 100%; }
.omni-dashboard__toolbar button, .omni-dashboard__editor-heading button {
  display: inline-flex; gap: 6px; justify-content: center; align-items: center;
}
.omni-dashboard__period {
  position: relative; display: flex; align-items: center; max-width: 100%;
}
.omni-dashboard__period .omni-dashboard__icon {
  position: absolute; color: var(--omni-muted); pointer-events: none;
}
.omni-dashboard__period .omni-dashboard__icon:first-child { inset-inline-start: 12px; }
.omni-dashboard__period .omni-dashboard__icon:last-child { inset-inline-end: 10px; }
.omni-dashboard__period select {
  appearance: none; padding: 0 32px 0 36px; font: inherit; font-weight: 550; text-overflow: ellipsis;
  border: 1px solid var(--omni-rule); border-radius: var(--omni-control-radius);
  background: var(--omni-panel); color: inherit; max-width: 100%;
}
.omni-dashboard__date { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--omni-muted); }
.omni-dashboard__date input { width: auto !important; min-width: 0; max-width: 100%; }
.omni-dashboard__toolbar button:is([aria-pressed='true'],[aria-expanded='true']) {
  color: var(--omni-accent) !important; background: var(--omni-hover) !important;
  border-color: color-mix(in srgb, var(--omni-accent) 55%, var(--omni-rule)) !important;
}
.omni-dashboard__history { display: flex; }
.omni-dashboard__history button {
  background: var(--omni-panel); color: inherit; border: 1px solid var(--omni-rule); cursor: pointer;
  min-height: var(--omni-control-height); min-width: var(--omni-control-height); padding: 0;
  border-radius: var(--omni-control-radius);
}
.omni-dashboard__history button:first-child { border-start-end-radius: 0; border-end-end-radius: 0; }
.omni-dashboard__history button:last-child {
  border-start-start-radius: 0; border-end-start-radius: 0; margin-inline-start: -1px;
}
.omni-dashboard__history button:focus-visible { z-index: 1; }
.omni-dashboard__options { gap: 12px 20px; align-items: end; }
.omni-dashboard__options > label, .omni-dashboard__panel label { display: grid; gap: 4px; max-width: 100%; font-weight: 550; }
.omni-dashboard__options > label:has(input[type=checkbox]) {
  display: flex; align-items: center; gap: 8px; min-height: var(--omni-control-height);
}
.omni-dashboard__exploration {
  display: grid; gap: 12px; flex-basis: 100%; padding: 12px 16px; background: var(--omni-panel);
  border-radius: var(--omni-panel-radius); border: 1px solid var(--omni-rule);
}
.omni-dashboard__exploration-fields { align-items: end; gap: 8px 12px; }
.omni-dashboard__exploration-fields label { font-weight: 550; }
.omni-dashboard__panel { display: grid; grid-template-columns: minmax(0,1fr); gap: 16px; }
.omni-dashboard__panel p { max-width: 74ch; }
.omni-dashboard__panel > *, .omni-dashboard__panel details > div > * { min-width: 0; }
.omni-dashboard__panel[role=dialog] { max-width: 560px; margin-inline: auto; }
.omni-dashboard__panel[role=dialog] > div { justify-content: flex-end; }
.omni-dashboard__canvas { min-width: 0; container: omni-dashboard-canvas / inline-size; }
.omni-dashboard__grid { min-width: 0; }
.omni-dashboard__grid[data-editing='true'] { padding-bottom: 12px; align-content: start; min-height: 124px; }
.omni-dashboard__scroll-anchor {
  position: absolute; width: 1px; height: 1px; left: 50%; top: 0; opacity: 0; pointer-events: none;
}
.omni-dashboard__grid[data-dragging='true'] {
  overflow-anchor: none;
  cursor: grabbing; user-select: none;
  background-image: linear-gradient(to right, var(--omni-rule) 1px, transparent 1px),
    linear-gradient(to bottom, var(--omni-rule) 1px, transparent 1px);
  background-size: calc((100% + ${GRID_GAP}px) / ${GRID_COLUMNS}) ${GRID_ROW_HEIGHT + GRID_GAP}px;
}
.omni-dashboard__drop {
  --marker: var(--omni-accent);
  pointer-events: none; z-index: 3; min-width: 0; display: grid; place-items: center;
  color: var(--marker); border: 2px solid currentColor; border-radius: var(--omni-panel-radius);
  background: color-mix(in srgb, currentColor 12%, transparent); padding: 6px;
}
.omni-dashboard__drop[data-blocked='true'] { --marker: var(--omni-danger); border-style: dashed; }
.omni-dashboard__drop > div {
  position: sticky; top: 12px; bottom: 12px;
  display: grid; gap: 2px; min-width: 0; max-width: 100%; text-align: center; padding: 8px 12px;
  background: var(--omni-panel); border-radius: var(--omni-control-radius); box-shadow: 0 3px 14px #0002;
  font-size: 12px; font-variant-numeric: tabular-nums;
}
.omni-dashboard__drop strong { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.omni-dashboard__drop[data-resizing='true'] { align-items: end; padding-bottom: 16px; }
.omni-dashboard__drop span { color: var(--omni-muted); }
.omni-dashboard__widget[data-gesture='true'] > .omni-dashboard__tile-body { opacity: .48; }
.omni-dashboard__widget[data-shifted='true'] { outline: 1px dashed var(--omni-accent); outline-offset: -2px; }
.omni-dashboard__widget > .omni-dashboard__drop { position: absolute; inset: 0; }
.omni-dashboard__height {
  position: absolute; bottom: 0; left: 50%; transform: translateX(-50%); width: min(42%, 112px);
  height: 18px; padding: 0; border: 0; background: transparent; color: var(--omni-muted); cursor: ns-resize;
  border-radius: var(--omni-control-radius);
}
.omni-dashboard__height::before { content: ''; width: 36px; height: 3px; border-radius: 2px; background: currentColor; opacity: .6; }
.omni-dashboard__height:is(:hover,:focus-visible)::before { opacity: 1; }
.omni-dashboard__grid[data-editing='true'] .omni-dashboard__widget-title { user-select: none; cursor: grab !important; }
.omni-dashboard__grid[data-dragging='true'] .omni-dashboard__widget-title { cursor: grabbing !important; }
.omni-dashboard__widget[data-swap='true'] .omni-dashboard__tile-body { opacity: .45; }
.omni-dashboard__handle:is(:hover,:focus-visible) { background: var(--omni-hover-strong) !important; color: var(--omni-accent) !important; }
.omni-dashboard__layout-helper {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px;
  font-size: 12px; color: var(--omni-muted); margin-bottom: 12px;
}
.omni-dashboard__layout-helper button { display: inline-flex; gap: 6px; align-items: center; }
.omni-dashboard__layout-helper > div { flex: 1 1 260px; }
.omni-dashboard__layout strong .omni-dashboard__dimensions { display: block; }
.omni-dashboard__step-note, .omni-dashboard__conflict { flex-basis: 100%; font-size: 12px; color: var(--omni-muted); }
.omni-dashboard__conflict { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; color: var(--omni-danger); }
.omni-dashboard__overview .omni-dashboard__layout { position: sticky; top: 0; z-index: 2; }
.omni-dashboard__overview [role='status'] { flex: 1 1 240px; font-size: 13px; }
.omni-dashboard__map {
  display: grid; grid-template-columns: repeat(${GRID_COLUMNS}, minmax(0, 1fr)); grid-auto-rows: 20px; gap: 6px;
}
.omni-dashboard__map button {
  display: grid; align-content: center; justify-items: center; gap: 2px; padding: 2px 6px;
  border: 1px solid var(--omni-rule); border-radius: var(--omni-control-radius); cursor: pointer;
  background: var(--omni-panel); color: inherit; font: inherit; font-size: 12px;
}
.omni-dashboard__map button > svg:not(.omni-dashboard__icon) { width: min(80px, 100%); height: 36px; margin-bottom: 4px; }
.omni-dashboard__map strong { max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 600; }
.omni-dashboard__map span { color: var(--omni-muted); font-size: 11px; font-variant-numeric: tabular-nums; }
.omni-dashboard__map .omni-dashboard__vacancy { border: 1px dashed var(--omni-muted); background: transparent; color: var(--omni-accent); }
.omni-dashboard__map button[aria-disabled='true'] { cursor: default; }
.omni-dashboard__map button:not([aria-disabled='true']):is(:hover,:focus-visible) { border-color: var(--omni-accent); background: var(--omni-hover); }
.omni-dashboard__map button[aria-pressed='true'] {
  color: var(--omni-accent); background: var(--omni-hover-strong); outline: 2px solid currentColor; outline-offset: -2px;
}
.omni-dashboard__map button[aria-pressed='true']:focus-visible { outline-offset: 2px; }
@container omni-dashboard-canvas (width < 560px) {
  .omni-dashboard__map { gap: 4px; grid-auto-rows: 26px; }
  .omni-dashboard__map strong { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; line-height: 1.25; }
  .omni-dashboard__overview [role='status'] { grid-column: 1 / -1; flex-basis: 100%; }
  .omni-dashboard__layout .omni-dashboard__step-note, .omni-dashboard__layout .omni-dashboard__conflict { grid-column: 1 / -1; }
  .omni-dashboard__overview .omni-dashboard__layout { display: flex; }
}
.omni-dashboard__widget, .omni-dashboard__preview-plot { container: omni-tile / inline-size; }
/* Resolve the inset inside the tile. On the container itself cqi would refer to the full canvas. */
.omni-dashboard__tile-body {
  --inset: min(var(--omni-tile-padding), clamp(16px, 9cqi, 36px));
  display: flex; flex-direction: column; flex: 1 1 auto; gap: 8px;
  min-width: 0; min-height: 0; padding: var(--inset);
  overflow: auto; scrollbar-width: thin; scrollbar-color: var(--omni-rule) transparent;
}
@container omni-tile (width < 256px) {
  .omni-dashboard__tile-body { --inset: min(var(--omni-tile-padding),12px); }
}
[data-short='true'] > .omni-dashboard__tile-body { padding-block: min(12px,var(--inset)); }
.omni-dashboard :is(.omni-dashboard__tile-body,.omni-dashboard__widget-space):focus-visible {
  outline: 2px solid var(--omni-accent); outline-offset: -2px;
}
.omni-dashboard__tile-heading { font-weight: 630; line-height: 1.35; }
.omni-dashboard__widget-header { display: flex; flex: none; align-items: center; gap: 4px; }
.omni-dashboard__widget-header > .omni-dashboard__tile-heading { width: 100%; }
.omni-dashboard__widget-header button:focus-visible { z-index: 1; }
.omni-dashboard__handle { touch-action: none; user-select: none; display: grid; place-items: center; }
.omni-dashboard__widget-space {
  display: flex; flex-direction: column; min-height: 0; min-width: 0; flex: 1 0 auto;
}
.omni-dashboard__grid[data-editing='true'] .omni-dashboard__tile-body {
  overflow: hidden; gap: 4px; padding-block: min(8px,var(--inset)) 0;
}
.omni-dashboard__grid[data-editing='true'] .omni-dashboard__widget-header {
  margin-inline: max(-8px, calc(4px - var(--inset)));
}
.omni-dashboard__grid[data-editing='true'] .omni-dashboard__widget-space {
  flex: 1 1 auto; overflow: auto; scrollbar-width: thin; padding-bottom: 24px;
}
.omni-dashboard__grid[data-editing='true'] [data-short='true'] .omni-dashboard__widget-space {
  padding-bottom: 12px;
}
.omni-dashboard__links { margin: 0; padding: 0 2px; list-style: none; }
.omni-dashboard__links li + li { border-top: 1px solid var(--omni-rule); }
.omni-dashboard__links a {
  display: inline-flex; gap: 8px; align-items: center; max-width: 100%; padding: 8px 0;
  min-height: 40px; box-sizing: border-box;
  font-size: 13px; font-weight: 600; line-height: 1.5; text-underline-offset: 3px; overflow-wrap: anywhere;
}
.omni-dashboard__links a > :last-child { min-width: 0; }
.omni-dashboard__link-icon { display: flex; flex: none; }
.omni-dashboard__widget[data-selected='true'] {
  outline: 2px solid var(--omni-accent); outline-offset: -2px;
}
.omni-dashboard__widget[data-gesture='true'] .omni-dashboard__handle:first-child { cursor: grabbing; }
.omni-dashboard__widget-title {
  flex: 1; min-width: 0; min-height: 28px; text-align: start; overflow-wrap: anywhere; appearance: none;
}
.omni-dashboard__widget-title > span {
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
  line-height: 1.25; max-height: 2.5em; overflow: hidden;
}
.omni-dashboard__widget-gear { display: grid; place-items: center; color: var(--omni-muted); }
.omni-dashboard__layout {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12px;
  padding: 12px; margin-bottom: 12px; border: 1px solid var(--omni-rule);
  background: var(--omni-panel); border-radius: var(--omni-panel-radius); max-height: 45dvh; overflow: auto;
}
.omni-dashboard__layout:focus-visible { outline: 2px solid var(--omni-accent); outline-offset: -2px; }
.omni-dashboard__layout-mobile { display: none; }
.omni-dashboard__layout strong { flex: 1 1 110px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.omni-dashboard__order { display: flex; align-items: center; gap: 6px; flex: 1 1 235px; grid-column: 1 / -1; }
.omni-dashboard__order select { flex: 1; width: 0; text-overflow: ellipsis; }
.omni-dashboard__order select, .omni-dashboard__layout button, .omni-dashboard__conflict button, .omni-dashboard__sizes button {
  min-height: var(--omni-control-height); min-width: var(--omni-control-height); padding: 6px 8px; border-radius: var(--omni-control-radius);
  border: 1px solid var(--omni-rule); background: var(--omni-panel); color: inherit;
  font: inherit; font-size: 12px; font-weight: 550; cursor: pointer;
}
.omni-dashboard__steps { display: flex; align-items: center; gap: 6px; font-variant-numeric: tabular-nums; }
.omni-dashboard__sizes {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px;
  min-width: 0; flex: 2 1 340px;
}
.omni-dashboard__sizes button { display: grid; place-content: center; gap: 3px; padding: 6px 2px; min-height: 48px; }
.omni-dashboard__dimensions { font-size: 11px; font-variant-numeric: tabular-nums; color: var(--omni-muted); font-weight: 450; }
.omni-dashboard__conflict button { color: var(--omni-accent); }
.omni-dashboard__conflict button:hover, .omni-dashboard__layout button:enabled:hover, .omni-dashboard__sizes button:hover { background: var(--omni-hover); }
.omni-dashboard__sizes button[aria-pressed='true'], .omni-dashboard__layout .omni-dashboard__layout-done {
  background: var(--omni-hover); color: var(--omni-accent); border-color: currentColor;
}
.omni-dashboard__sizes button[aria-pressed='true'] .omni-dashboard__dimensions { color: inherit; }
.omni-dashboard__config-fieldset .omni-dashboard__sizes { flex: none; grid-template-columns: repeat(2,minmax(0,1fr)); }
.omni-dashboard__config-fieldset .omni-dashboard__sizes button { min-height: 44px; }
.omni-dashboard__editor {
  display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr);
}
.omni-dashboard__config {
  display: grid; grid-template-columns: minmax(0, 1fr) clamp(324px, 30cqi, 400px);
  align-items: start; gap: ${surface.sectionGap}px; min-width: 0;
}
.omni-dashboard__config-bar, .omni-dashboard__editor-heading {
  display: flex; align-items: center; gap: 12px; min-width: 0;
}
.omni-dashboard__config-bar {
  justify-content: space-between; flex-wrap: wrap; padding-bottom: 12px;
  border-bottom: 1px solid var(--omni-rule); background: var(--omni-bg);
}
.omni-dashboard__editor-heading h2 { font-size: 22px; }
.omni-dashboard__back {
  width: var(--omni-control-height); height: var(--omni-control-height);
  border: 1px solid var(--omni-rule); color: inherit; background: var(--omni-panel);
  border-radius: var(--omni-control-radius); cursor: pointer;
}
.omni-dashboard__config-preview {
  min-width: 0; display: grid; grid-template-columns: minmax(0,1fr);
  align-content: start; gap: 12px; position: sticky; top: 12px;
}
.omni-dashboard__preview-meta {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px;
}
.omni-dashboard__preview-meta h3 { font-size: 16px; margin: 0; line-height: 1.3; }
.omni-dashboard__preview-meta span { font-size: 12px; color: var(--omni-muted); }
.omni-dashboard__preview-controls, .omni-dashboard__mobile-panels {
  display: flex; align-items: stretch; gap: 2px; padding: 3px; border-radius: 10px;
  background: color-mix(in srgb,var(--omni-foreground) 7%,transparent);
}
.omni-dashboard__mobile-panels { display: none; }
.omni-dashboard :is(.omni-dashboard__preview-controls,.omni-dashboard__mobile-panels) button {
  background: transparent; color: var(--omni-muted); flex: 1 1 auto;
  border: 0; border-radius: 7px; padding: 6px 12px; cursor: pointer;
  min-height: 32px; white-space: normal; font: inherit; font-weight: 550;
}
.omni-dashboard :is(.omni-dashboard__preview-controls,.omni-dashboard__mobile-panels) button[aria-pressed='true'] {
  background: var(--omni-panel); color: var(--omni-accent);
  box-shadow: 0 1px 3px #0002;
}
.omni-dashboard__preview-plot { min-height: var(--omni-dashboard-min-height, 0); }
.omni-dashboard__preview-plot[data-width='compact'] { width: min(100%, 340px); justify-self: center; }
.omni-dashboard__preview-plot:not([data-width='canvas']) .omni-dashboard__tile-body { max-height: max(440px,75dvh); }
.omni-dashboard__preview-plot:not([data-width='canvas']) { min-height: min(360px, var(--omni-preview-height)); }
@container omni-dashboard (width >= ${POSITIONED_CANVAS_MIN_WIDTH}px) {
  .omni-dashboard__config-preview[data-width='canvas'] .omni-dashboard__preview-meta {
    width: min(100%, max(400px, var(--omni-preview-width))); justify-self: center;
  }
  .omni-dashboard__preview-plot[data-width='canvas'] {
    width: min(100%, var(--omni-preview-width)); height: var(--omni-preview-height); justify-self: center;
  }
  .omni-dashboard__widget[data-kind='answers'] .omni-dashboard__widget-space,
  .omni-dashboard__preview-plot[data-width='canvas'][data-kind='answers'] .omni-dashboard__widget-space {
    flex: 1 1 0; min-height: 90px;
  }
}
.omni-dashboard__config-fieldset {
  display: flex; flex-direction: column; gap: 12px; min-width: 0;
  container: omni-inspector / inline-size;
}
.omni-dashboard__config-fieldset label { display: grid; align-content: end; gap: 4px; min-width: 0; font-weight: 550; }
.omni-dashboard__config-fieldset label:has(input[type=checkbox]) { cursor: pointer; font-weight: 450; }
.omni-dashboard__config-fieldset label:has(input[type=checkbox]) input { margin-top: 1px; }
.omni-dashboard__config-fieldset input[type=color] {
  border-radius: var(--omni-control-radius); border: 1px solid var(--omni-rule); padding: 3px;
  background: var(--omni-panel); height: var(--omni-control-height); cursor: pointer;
}
.omni-dashboard__config-fieldset .omni-dashboard__comparison-field {
  display: flex; align-items: flex-start; gap: 8px; padding: 12px;
  font-size: 13px; border-radius: var(--omni-control-radius); background: var(--omni-hover);
}
.omni-dashboard__comparison-field small { display: block; margin-top: 4px; color: var(--omni-muted); font-size: 12px; }
.omni-dashboard__analysis-metric {
  display: grid; gap: 8px; min-width: 0; padding-block: 12px; border-block: 1px solid var(--omni-rule);
}
.omni-dashboard__analysis-metric + .omni-dashboard__analysis-metric { border-top: 0; padding-top: 0; }
.omni-dashboard__analysis-metric > div { min-width: 0; }
.omni-dashboard__analysis-hint { font-size: 12px; line-height: 1.5; margin: -4px 0 0; color: var(--omni-muted); }
.omni-dashboard__config-fieldset summary { cursor: pointer; font-size: 13px; font-weight: 600; padding-block: 12px; }
.omni-dashboard__config-fieldset details { border-top: 1px solid var(--omni-rule); }
.omni-dashboard__config-fieldset > details + details { margin-top: -12px; }
.omni-dashboard__config-fieldset details > div { margin-block: 0 16px; }
.omni-dashboard__appearance { display: grid; }
.omni-dashboard__appearance > details:first-child { border-top: 0; }
.omni-dashboard__config-fieldset .omni-dashboard__check { display: flex; align-items: start; gap: 8px; font-size: 13px; padding-block: 4px; }
.omni-dashboard__check:hover, .omni-dashboard__config-fieldset summary:hover { color: var(--omni-accent); }
.omni-dashboard__field-pairs { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 12px; }
.omni-dashboard__field-pairs > label { grid-template-rows: 1fr auto; }
.omni-dashboard__field-pairs > label:last-child:nth-child(odd) { grid-column: 1 / -1; }
.omni-dashboard__editor-tabs {
  display: flex; align-items: stretch; justify-content: space-between; gap: 8px; margin-top: -8px;
  border-bottom: 1px solid var(--omni-rule);
}
.omni-dashboard__editor-tabs button {
  font: inherit; font-size: 13px; font-weight: 550; cursor: pointer; color: var(--omni-muted);
  background: transparent; padding: 10px 4px; border: 0; border-bottom: 2px solid transparent; margin-bottom: -1px;
}
.omni-dashboard__editor-tabs button[aria-pressed='true'] { color: var(--omni-accent); border-color: currentColor; }
.omni-dashboard__widget-actions {
  display: flex; flex-wrap: wrap; gap: 8px; justify-content: space-between;
  border-top: 1px solid var(--omni-rule); padding-top: 16px;
}
.omni-dashboard__gallery { display: grid; gap: 16px; min-width: 0; grid-template-columns: minmax(0,1fr); }
.omni-dashboard__library { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(188px,100%),1fr)); gap: 12px; }
.omni-dashboard__library button {
  display: grid; align-content: start; gap: 12px; text-align: start; grid-template-columns: minmax(0,1fr);
}
.omni-dashboard__library button:hover:enabled { border-color: var(--omni-accent) !important; }
.omni-dashboard__library svg { width: 100%; max-height: 60px; }
.omni-dashboard__sample { background: var(--omni-hover); border-radius: 6px; display: grid; place-items: center; }
.omni-dashboard__filter-editor { display: grid; gap: 12px; }
.omni-dashboard__filter-field { display: grid; gap: 4px; min-width: 0; }
.omni-dashboard__config-fieldset .omni-dashboard__filter-mode { display: flex; gap: 8px; align-items: center; justify-content: center; }
.omni-dashboard__filter-mode input { margin: 0; }
.omni-chart-slot { container: omni-chart / inline-size; overflow-wrap: anywhere; }
.omni-widget-pager { container: omni-pager / inline-size; min-width: 0; font-variant-numeric: tabular-nums; }
.omni-widget-pager button { display: grid; place-items: center; padding: 3px 8px; min-height: 32px; min-width: 32px; }
.omni-widget-pager button svg { display: none; }
@container omni-pager (width < 265px) {
  .omni-widget-pager button { padding: 3px; }
  .omni-widget-pager button svg { display: block; }
  .omni-widget-pager button span { display: none; }
}
.omni-chart-kpi { display: flex; flex: 1 1 auto; min-width: 0; flex-direction: column; justify-content: center; gap: 6px; }
.omni-chart-metric { display: flex; flex-wrap: wrap; align-items: baseline; gap: 5px 12px; min-width: 0; }
.omni-chart-metric__value {
  line-height: 1.12; font-weight: 650; letter-spacing: -.035em; font-variant-numeric: tabular-nums; overflow-wrap: anywhere;
}
.omni-chart-metric__value[data-missing='true'] { color: var(--omni-muted); font-size: 15px !important; letter-spacing: 0; }
.omni-chart-comparison {
  display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px 8px;
  color: var(--omni-muted); font-size: 12px; line-height: 1.3; font-variant-numeric: tabular-nums;
}
.omni-chart-kpi[data-align='center'] .omni-chart-comparison { justify-content: center; }
.omni-chart-kpi[data-align='right'] .omni-chart-comparison { justify-content: flex-end; }
.omni-chart-comparison__value {
  display: inline-flex; align-items: center; gap: 3px; padding: 3px 6px;
  color: var(--omni-accent); background: var(--omni-hover); border-radius: 5px; line-height: 1.2;
}
@container omni-chart (width < 256px) {
  .omni-chart-comparison { font-size: 11px; gap: 4px 6px; }
}
/* The two-row preset must also fit a translated comparison on a second line. */
@container omni-tile (width < 300px) {
  [data-short='true'] > .omni-dashboard__tile-body { gap: 4px; padding-block: min(10px,var(--inset)); }
  [data-short='true'] .omni-chart-kpi { gap: 4px; }
  [data-short='true'] .omni-chart-comparison { row-gap: 2px; }
}
.omni-chart-comparison__value svg { width: 12px; height: 12px; }
.omni-chart-change-note { color: var(--omni-muted); font-size: 11px; }
.omni-chart-content, .omni-chart-timeline, .omni-chart-columns {
  display: flex; flex-direction: column; min-width: 0; flex: 1 1 auto; gap: 8px;
}
.omni-chart-timeline__grid, .omni-chart-columns__grid {
  display: grid; grid-template-columns: max-content minmax(0,1fr);
  grid-template-rows: minmax(82px,1fr) auto; gap: 8px; flex: 1 1 120px; padding-top: 6px; min-height: 104px;
}
.omni-chart-timeline__axis, .omni-chart-columns__axis {
  display: grid; position: relative; font-size: 11px; font-variant-numeric: tabular-nums; min-width: 24px;
}
.omni-chart-timeline__axis span, .omni-chart-columns__axis span {
  grid-area: 1 / 1; position: relative; justify-self: end; align-self: start; white-space: nowrap;
}
.omni-chart-timeline__axis span { transform: translateY(-50%); }
.omni-chart-columns__axis span { align-self: end; transform: translateY(50%); }
.omni-chart-timeline { color: var(--omni-muted); }
.omni-chart-timeline:has(.omni-chart-period-legend) .omni-chart-timeline__grid {
  grid-template-rows: minmax(102px,1fr) auto; min-height: 124px;
}
.omni-chart-timeline__axis, .omni-chart-columns__axis { grid-column: 1; grid-row: 1; }
.omni-chart-timeline__plot, .omni-chart-columns__plot { grid-column: 2; grid-row: 1; }
.omni-chart-timeline__plot { position: relative; min-width: 0; border-radius: 3px; }
.omni-chart-slot :is([data-chart-point],[role='application']):focus-visible {
  outline: 2px solid var(--omni-accent); outline-offset: -2px;
}
.omni-chart-timeline__plot svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; overflow: visible; }
.omni-chart-timeline__dates, .omni-chart-columns__labels {
  grid-column: 2; grid-row: 2; gap: 5px;
  min-width: 0; font-size: 11px; line-height: 1.4; color: var(--omni-muted);
}
.omni-chart-timeline__dates { position: relative; height: 17px; font-variant-numeric: tabular-nums; }
.omni-chart-timeline__dates span {
  position: absolute; min-width: 0; max-width: 12%; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; transform: translateX(-50%);
}
.omni-chart-timeline__dates span[data-edge='start'] { transform: none; }
.omni-chart-timeline__dates span[data-edge='end'] { transform: translateX(-100%); }
.omni-chart-timeline__targets { position: absolute; inset: 0; cursor: crosshair; }
.omni-chart-timeline__targets > span { position: absolute; inset-block: 0; }
.omni-chart-tooltip {
  --omni-tooltip-width: min(218px, calc(100% - 8px));
  position: absolute; display: grid; gap: 4px; width: var(--omni-tooltip-width);
  z-index: 2; pointer-events: none; box-sizing: border-box;
  background: var(--omni-panel); color: var(--omni-foreground); border: 1px solid var(--omni-rule);
  border-radius: 8px; padding: 8px 10px; box-shadow: 0 3px 14px #0002; overflow-wrap: anywhere;
}
.omni-chart-tooltip[hidden] { visibility: hidden; }
.omni-chart-tooltip[data-compact='true'] { padding: 3px 7px; gap: 2px; }
.omni-chart-tooltip[data-compact='true'] > .omni-chart-tooltip__date { display: none; }
.omni-chart-tooltip[data-compact='true'] .omni-chart-tooltip__value + .omni-chart-tooltip__value { padding-top: 2px; }
.omni-chart-period-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; font-size: 12px; }
.omni-chart-period-legend span { display: inline-flex; gap: 6px; align-items: center; }
.omni-chart-period-legend i { width: 16px; border-top: 2px solid; }
.omni-chart-tooltip__date { font-size: 11px; line-height: 1.35; color: var(--omni-muted); }
.omni-chart-tooltip__value {
  display: flex; flex-wrap: wrap; gap: 2px 6px; align-items: center;
  font-size: 13px; line-height: 1.25; font-variant-numeric: tabular-nums;
}
.omni-chart-tooltip__value > span:not(.omni-chart-swatch) { flex: 1; min-width: 0; font-size: 11px; color: var(--omni-muted); }
.omni-chart-tooltip__value > strong { min-width: 0; }
.omni-chart-tooltip__value + .omni-chart-tooltip__value { border-top: 1px solid var(--omni-rule); padding-top: 4px; }
.omni-chart-tooltip__value .omni-chart-swatch { flex: 0 0 7px; }
.omni-chart-sr { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.omni-chart-empty { display: grid; flex: 1 1 auto; place-items: center; min-height: 70px; padding: 10px; text-align: center; font-size: 12px; color: var(--omni-muted); }
.omni-chart-target { color: var(--omni-muted); font-size: 11px; margin-inline-start: auto; }
.omni-chart-point { position: absolute; width: 5px; height: 5px; border-radius: 50%; pointer-events: none; transform: translate(-50%,-50%); }
.omni-chart-point--active { width: 10px; height: 10px; border: 2px solid; background: var(--omni-panel); box-shadow: 0 0 0 2px var(--omni-panel); box-sizing: border-box; }
.omni-chart-donut { display: flex; flex-direction: column; flex: 1 1 auto; min-width: 0; gap: 8px; }
/* Let mobile rows grow with their content. Only the positioned canvas has
   a fixed height to share between the plot, comparison and pager. */
.omni-chart-donut__space { container: omni-donut-space / inline-size; display: grid; align-items: safe center; flex: 1 0 auto; }
.omni-chart-donut__main {
  --column: 182px;
  position: relative; display: grid; align-items: safe center; align-content: safe center;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, var(--column)), 1fr));
  width: min(100%, 752px); justify-self: center; gap: clamp(8px, 2.5cqi, 20px);
}
.omni-chart-donut__plot { display: grid; place-items: center; min-width: 0; }
.omni-chart-donut__figure { width: min(100%, 264px); container: omni-donut / inline-size; position: relative; }
@container omni-dashboard (width >= ${POSITIONED_CANVAS_MIN_WIDTH}px) {
  .omni-dashboard__widget[data-kind='donut'], .omni-dashboard__preview-plot[data-kind='donut'][data-width='canvas'] {
    container-type: size;
  }
  :is(.omni-dashboard__grid, .omni-dashboard__preview-plot[data-width='canvas']) .omni-chart-donut__space {
    container-type: size; flex: 1 0 108px; grid-template: minmax(0,1fr) / minmax(0,1fr);
    overflow: auto; scrollbar-width: thin;
  }
}
/* Keep neighbouring survey rings level even when their headings wrap. */
@container omni-tile (width < 400px) and (height >= 450px) {
  .omni-dashboard__tile-heading { min-height: 3lh; }
}
@container omni-donut-space (height >= 0px) {
  .omni-chart-donut__main {
    /* Stack when the circle would gain at least 32px after reserving the
       visible legend rows and gap. The grid uses the actual wrapped height. */
    --column: clamp(122px, calc(100cqb - var(--omni-donut-rows) * 40px - 44px), 256px);
    height: 100%; grid-template-rows: minmax(108px, min(100cqi, 100cqb, 360px));
    grid-auto-rows: max-content;
  }
  .omni-chart-donut__plot { container-type: size; align-self: stretch; grid-template: minmax(0,1fr) / minmax(0,1fr); }
  .omni-chart-donut__figure { width: min(100cqi, 100cqb); }
  .omni-chart-donut__legend { min-height: 0; max-height: 100%; overflow: auto; scrollbar-width: thin; }
  /* External totals keep their own line box even while a smaller slice is active. */
  .omni-chart-donut__figure:has([data-length='long']) { width: 100%; }
  .omni-chart-donut__figure:has([data-length='long']) svg {
    max-width: min(360px, 100cqb - 52px); margin-inline: auto;
  }
  @container omni-donut (width < 144px) {
    .omni-chart-donut__figure:has([data-length='medium']) svg {
      max-width: calc(100cqb - 44px); margin-inline: auto;
    }
  }
}
@container omni-donut-space (width < 370px) and (height >= 360px) {
  /* Match the space for three two-line answers, without capping longer lists. */
  .omni-chart-donut__main { grid-auto-rows: minmax(148px, max-content); }
  .omni-chart-donut__key { min-height: 44px; }
}
.omni-chart-donut__figure path { transition: opacity .16s ease-out; cursor: crosshair; }
.omni-chart-donut__center {
  position: absolute; inset: 26% 18%; display: grid; align-content: center; justify-items: center;
  pointer-events: none; text-align: center; gap: 3px; font-variant-numeric: tabular-nums;
  container-type: inline-size; grid-template-columns: minmax(0,1fr);
}
.omni-chart-donut__center strong { font-weight: 650; letter-spacing: -.035em; }
.omni-chart-donut__center span { color: var(--omni-muted); font-size: clamp(11px, 7.5cqi, 13px); }
.omni-chart-donut__center :is(strong,span) { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.omni-chart-donut__center[data-length='long'] { position: static; height: 52px; }
.omni-chart-donut__center[data-length='long'] strong { white-space: normal; text-wrap: balance; line-height: 1.15; }
@container omni-donut (width < 144px) {
  .omni-chart-donut__center[data-length='medium'] { position: static; height: 44px; }
}
.omni-chart-donut__legend {
  container: omni-legend / inline-size; display: grid; gap: 2px; min-width: 0;
  width: min(100%, 380px); justify-self: center;
}
.omni-chart-donut__key {
  display: flex; gap: 2px; align-items: center; min-width: 0;
  border-radius: 6px; font-size: clamp(12px, 5cqi, 13px); font-variant-numeric: tabular-nums;
}
.omni-chart-donut__key[data-highlight='true'] { background: var(--omni-hover); }
.omni-chart-donut__inspect {
  display: grid; grid-template-columns: 7px minmax(0,1fr) fit-content(56%); align-items: center;
  flex: 1; min-width: 0; gap: 6px; cursor: pointer; color: inherit; font: inherit;
  background: transparent; border: 0; text-align: start; padding: 6px 4px; min-height: 36px;
}
.omni-chart-donut__label { white-space: normal; line-height: 1.35; overflow-wrap: anywhere; }
.omni-chart-donut__values {
  grid-column: 3; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 2px 8px;
  font-variant-numeric: tabular-nums; line-height: 1.25;
}
.omni-chart-donut__values:nth-child(2) { grid-column: 2 / -1; }
.omni-chart-donut__share { color: var(--omni-muted); min-width: 6ch; text-align: end; }
@container omni-legend (width < 224px) {
  .omni-chart-donut__inspect { grid-template-columns: 7px minmax(0,1fr); row-gap: 2px; padding: 4px; line-height: 1.3; }
  .omni-chart-donut__values { grid-column: 2; justify-content: start; }
  .omni-chart-donut__share { min-width: 0; }
}
@container omni-legend (186px <= width < 224px) {
  .omni-chart-donut__inspect:has(.omni-chart-donut__label) {
    grid-template-columns: 7px minmax(0,1fr) fit-content(44%);
  }
  .omni-chart-donut__label + .omni-chart-donut__values { grid-column: 3; display: grid; text-align: end; }
}
@container omni-legend (width < 310px) {
  .omni-chart-donut__main:has(.omni-chart-donut__center:not([data-length='short'])) .omni-chart-donut__inspect {
    grid-template-columns: 7px minmax(0,1fr); row-gap: 2px;
  }
  .omni-chart-donut__main:has(.omni-chart-donut__center:not([data-length='short'])) .omni-chart-donut__values {
    grid-column: 2; display: flex; justify-content: start;
  }
  .omni-chart-donut__values strong { text-wrap: balance; letter-spacing: -.02em; }
}
.omni-chart-donut__filter {
  display: grid; place-items: center; width: 32px; min-height: 32px; padding: 2px; cursor: pointer;
  background: transparent; border: 0; color: var(--omni-muted); border-radius: 5px;
}
.omni-chart-donut__filter:hover { background: var(--omni-hover-strong); color: var(--omni-accent); }
.omni-chart-swatch { width: 7px; height: 7px; border-radius: 50%; }
.omni-chart-donut__remainder { font-size: 11px; color: var(--omni-muted); }
.omni-chart-donut__remainder summary { cursor: pointer; padding: 2px 0; }
.omni-chart-ranking {
  container: omni-ranking / inline-size; position: relative; display: flex; flex-direction: column;
  min-width: 0; gap: 4px; flex: 1 0 auto;
}
.omni-chart-ranking__row[data-series='1'] { flex: 1 0 auto; }
@container omni-ranking (width >= 316px) {
  .omni-chart-ranking__row[data-series='1'] { max-height: 56px; }
}
.omni-chart-ranking__row {
  display: grid; grid-template-columns: clamp(100px, 26cqi, 172px) minmax(0,1fr);
  align-items: center; width: 100%; min-width: 0; gap: 6px 12px; font: inherit; font-size: 13px; min-height: 36px;
  text-align: start; color: inherit; padding: 6px 2px; border: 0; background: transparent; border-radius: 5px;
}
.omni-chart-ranking__row, .omni-chart-stacked__row, .omni-chart-columns__bars, .omni-chart-heatmap__cell, .omni-chart-metric__inspect { cursor: pointer; }
.omni-chart-ranking__row[data-inspecting='true'], .omni-chart-stacked__row[data-inspecting='true'] { background: var(--omni-hover); }
.omni-chart-ranking__name {
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
  min-width: 0; overflow: hidden; overflow-wrap: anywhere;
}
.omni-chart-ranking__tracks { min-width: 0; display: grid; gap: 3px; }
.omni-chart-ranking__tracks:first-child { grid-column: 1 / -1; }
.omni-chart-ranking__track-group { display: grid; grid-template-columns: minmax(0,1fr) auto; align-items: center; gap: 6px; min-width: 0; }
.omni-chart-ranking__track-group > span:first-child:not(.omni-chart-ranking__track) { grid-column: 1 / -1; overflow-wrap: anywhere; }
.omni-chart-ranking__track-group > .omni-chart-ranking__track + span { width: clamp(52px,12cqi,84px); text-align: end; }
.omni-chart-ranking__track { position: relative; height: 10px; min-width: 0; border-radius: 3px; }
.omni-chart-ranking__bar { position: absolute; height: 100%; top: 50%; transform: translateY(-50%); border-radius: 3px; }
.omni-chart-ranking__mark { position: absolute; top: 50%; transform: translate(-50%,-50%); width: 6px; height: 6px; border-radius: 50%; }
.omni-chart-ranking > :last-child:not(.omni-chart-ranking__row,.omni-chart-tooltip) { margin-top: 5px; }
.omni-chart-stacked { position: relative; display: grid; gap: 12px; min-width: 0; }
.omni-chart-stacked__row {
  display: grid; gap: 5px; padding: 2px 0; text-align: start; font: inherit; font-size: 12px;
  color: inherit; background: transparent; border: 0; border-radius: 4px; overflow-wrap: anywhere;
}
.omni-chart-metric__inspect { container-type: inline-size; position: relative; min-width: 0; border-radius: 4px; }
.omni-chart-answers { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; min-width: 0; gap: 8px; }
.omni-chart-answers ul {
  flex: 1 1 auto; min-height: 0; overflow: auto; overscroll-behavior: contain;
  margin: 0; padding: 0 3px; list-style: none; scrollbar-width: thin;
}
.omni-chart-answers ul:focus-visible { outline: 2px solid var(--omni-accent); outline-offset: -2px; border-radius: 4px; }
.omni-chart-answers li { padding: 8px 0; font-size: 13px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
.omni-chart-answers li + li { border-top: 1px solid var(--omni-rule); }
.omni-chart-answers > :last-child:not(ul) { flex-shrink: 0; }
.omni-chart-columns__grid { flex: 1 0 auto; }
.omni-chart-columns__viewport, .omni-chart-columns__scroll {
  position: relative; display: flex; flex-direction: column; flex: 1 0 auto; min-width: 0;
}
.omni-chart-columns__scroll {
  overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: thin; padding-block: 7px;
  scroll-padding-inline-start: 44px;
}
.omni-chart-columns__scroll .omni-chart-columns__grid { width: max-content; min-width: 100%; }
.omni-chart-columns__scroll .omni-chart-columns__bars { min-width: 32px; gap: 5px; }
.omni-chart-columns__scroll .omni-chart-columns__track { min-width: 12px; }
.omni-chart-columns__scroll .omni-chart-columns__axis {
  position: sticky; inset-inline-start: 0; z-index: 1; background: var(--omni-panel);
}
.omni-chart-columns__axis { color: var(--omni-muted); }
.omni-chart-columns__plot, .omni-chart-columns__labels { display: grid; gap: 5px; }
.omni-chart-columns__plot[data-hourly='true'], .omni-chart-columns__labels[data-hourly='true'] { gap: 2px; }
.omni-chart-columns__labels[data-hourly='true'] { white-space: nowrap; }
.omni-chart-columns__plot { min-width: 0; min-height: 82px; position: relative; align-items: stretch; }
.omni-chart-columns__rule { position: absolute; inset-inline: 0; border-top: 1px solid; pointer-events: none; }
.omni-chart-columns__bars { display: flex; position: relative; min-width: 0; padding: 0; border: 0; border-radius: 3px; background: transparent; }
.omni-chart-columns__bars[data-inspecting='true'] { background: var(--omni-hover-strong); }
.omni-chart-columns__track { flex: 1; position: relative; min-width: 0; }
.omni-chart-columns__bar {
  position: absolute; inset-inline: 8%; max-width: 64px; margin-inline: auto; border-radius: 3px 3px 1px 1px;
}
.omni-chart-columns__labels:not([data-hourly='true']) { text-align: center; padding-top: 5px; }
.omni-chart-columns__category {
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
  overflow: hidden; overflow-wrap: anywhere; contain: inline-size; min-width: 66px;
}
.omni-chart-columns__values { display: grid; gap: 5px; margin-bottom: 2px; }
.omni-chart-columns__value {
  color: var(--omni-foreground); font-size: 12px; font-variant-numeric: tabular-nums;
  white-space: nowrap; min-width: 30px;
}
.omni-chart-analysis { display: flex; flex: 1 1 auto; flex-direction: column; min-width: 0; gap: 12px; }
.omni-chart-analysis__note { font-size: 11px; line-height: 1.5; color: var(--omni-muted); }
.omni-chart-analysis__cards, .omni-chart-analysis__panels { display: grid; gap: 12px; }
.omni-chart-analysis__cards { grid-template-columns: repeat(auto-fit,minmax(min(100%,130px),1fr)); }
.omni-chart-analysis__panels { grid-template-columns: repeat(auto-fit,minmax(min(100%,210px),1fr)); }
.omni-chart-analysis__label { font-size: 12px; line-height: 1.4; overflow-wrap: anywhere; }
.omni-chart-analysis__cards .omni-chart-analysis__label { margin-bottom: 4px; }
.omni-chart-analysis__scales { display: grid; gap: 8px; }
.omni-chart-analysis__panels section {
  min-width: 0; display: flex; flex-direction: column; gap: 8px; padding-top: 7px; border-top: 1px solid var(--omni-rule);
}
.omni-chart-heatmap__cells { position: relative; display: grid; grid-template-columns: repeat(6,minmax(0,1fr)); gap: 5px; }
.omni-chart-heatmap__cell {
  position: relative; min-height: 34px; display: grid; place-items: center; align-content: center;
  gap: 2px; border: 1px solid; border-radius: 5px; overflow: hidden;
}
.omni-chart-heatmap__cell[data-inspecting='true'] { outline: 2px solid var(--omni-accent); outline-offset: -2px; }
.omni-chart-heatmap__value {
  position: relative; min-width: 0; max-width: 100%; padding-inline: 2px; box-sizing: border-box;
  font-size: 12px; font-variant-numeric: tabular-nums; text-align: center; overflow-wrap: anywhere;
}
@container omni-chart (width <= 550px) {
  .omni-chart-timeline__dates span[data-minor='true'] { display: none; }
  .omni-chart-timeline__dates span { max-width: 20%; }
}
@container omni-chart (272px <= width < 556px) {
  .omni-chart-analysis__cards:has(> :nth-child(4):last-child) { grid-template-columns: repeat(2,minmax(0,1fr)); }
}
@container omni-chart (width <= 315px) {
  .omni-chart-timeline__dates span { max-width: 45%; }
  .omni-chart-timeline__dates span[data-edge='inside'] { display: none; }
  .omni-chart-timeline__dates span[data-edge='inside']:only-child { display: block; }
  .omni-chart-heatmap__cells { grid-template-columns: repeat(4,minmax(0,1fr)); }
}
@container omni-chart (width < 200px) {
  .omni-chart-heatmap__cells { grid-template-columns: repeat(3,minmax(0,1fr)); }
}
@container omni-ranking (width < 316px) {
  .omni-chart-ranking__row { grid-template-columns: minmax(0,1fr); gap: 4px; padding-block: 5px; }
  .omni-chart-ranking__row[data-series='1'] { grid-template-columns: minmax(0,1fr) fit-content(52%); }
  .omni-chart-ranking__row[data-series='1'] :is(.omni-chart-ranking__tracks,.omni-chart-ranking__track-group) { display: contents; }
  .omni-chart-ranking__row[data-series='1'] .omni-chart-ranking__track { grid-row: 2; grid-column: 1 / -1; }
  .omni-chart-ranking__row[data-series='1'] .omni-chart-ranking__track + span { width: auto; grid-column: 2; grid-row: 1; }
}
@media (hover: hover) {
  .omni-dashboard :is(.omni-dashboard__toolbar,.omni-dashboard__config-bar,.omni-dashboard__panel,
    .omni-dashboard__options,.omni-dashboard__widget-header,.omni-dashboard__config-fieldset,
    .omni-dashboard__gallery,.omni-widget-pager) button:enabled:hover {
    background-image: linear-gradient(var(--omni-hover), var(--omni-hover)) !important;
  }
  .omni-dashboard :is(input,textarea,select):enabled:hover { border-color: var(--omni-muted) !important; }
}
@media (pointer: coarse) {
  .omni-widget-pager button, .omni-chart-donut__filter { min-height: 40px; min-width: 40px; }
  .omni-chart-donut__inspect, .omni-chart-ranking__row, .omni-chart-stacked__row { min-height: 40px; }
  .omni-dashboard__config-fieldset .omni-dashboard__check { padding-block: 8px; }
}
@media (min-height: 640px) {
  .omni-dashboard__config-bar { position: sticky; top: 0; z-index: 3; }
  .omni-dashboard__config-preview { top: 72px; }
  .omni-dashboard__config :is(summary,input,select,textarea,button) { scroll-margin-block-start: 76px; }
}
@media (max-height: 639px) {
  .omni-dashboard__config-preview { position: static; }
}
@container omni-inspector (width < 265px) {
  .omni-dashboard__editor-tabs { gap: 4px; }
  .omni-dashboard__editor-tabs button { padding-inline: 0; font-size: 12px; }
  .omni-dashboard__field-pairs { gap: 8px; }
}
@container omni-dashboard (width <= 760px) {
  .omni-dashboard__config { grid-template-columns: minmax(0,1fr); }
  .omni-dashboard__config-preview { position: static; }
  .omni-dashboard__config[data-panel='fields'] .omni-dashboard__config-preview,
  .omni-dashboard__config[data-panel='preview'] .omni-dashboard__config-fieldset { display: none; }
  .omni-dashboard__mobile-panels { display: grid; width: 100%; grid-template-columns: repeat(2,minmax(0,1fr)); }
  .omni-dashboard__config-bar { gap: 8px; padding: 4px 0 8px; border: 0; }
  .omni-dashboard__editor { gap: 4px; }
  .omni-dashboard__context { flex-basis: 100%; }
  .omni-dashboard__toolbar h1, .omni-dashboard__editor-heading h2 { font-size: 20px; }
  @media (min-height: 640px) {
    .omni-dashboard__config :is(summary,input,select,textarea,button) { scroll-margin-block-start: 168px; }
  }
}
@container omni-dashboard (width < ${POSITIONED_CANVAS_MIN_WIDTH}px) {
  .omni-dashboard__grid { --omni-dashboard-columns: 2; --omni-dashboard-auto-rows: auto; }
  .omni-dashboard__widget, .omni-dashboard__preview-plot {
    --omni-dashboard-column: 1 / -1; --omni-dashboard-row: auto;
    --omni-dashboard-min-height: 0px;
  }
  :is(.omni-dashboard__widget,.omni-dashboard__preview-plot)[data-kind='kpi'] {
    --omni-dashboard-min-height: clamp(120px, calc(80px + 20px * var(--omni-widget-rows)), 180px);
  }
  :is(.omni-dashboard__widget,.omni-dashboard__preview-plot):is([data-kind='line'],[data-kind='area'],[data-kind='hour'],[data-kind='analysis']) {
    --omni-dashboard-min-height: clamp(280px, calc(70px + 42px * var(--omni-widget-rows)), 440px);
  }
  .omni-dashboard__tile-body { max-height: max(440px,75dvh); }
  .omni-dashboard :is(.omni-dashboard__toolbar,.omni-dashboard__editor,.omni-dashboard__gallery,.omni-dashboard__options,.omni-dashboard__panel) { --omni-control-height: 40px; }
  .omni-chart-answers ul { max-height: max(320px, 55dvh); }
  .omni-dashboard__grid[data-editing='true'] .omni-dashboard__widget-space { padding-bottom: 32px; }
  .omni-dashboard__grid[data-dragging='true'] { background-image: none; }
  .omni-dashboard__drop strong { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .omni-dashboard__drop > div { padding: 4px; }
  .omni-dashboard__drop span:last-child { display: none; }
  .omni-dashboard__height { align-items: end; padding-bottom: 7px; }
  .omni-dashboard__widget-header button, .omni-dashboard__handle { min-height: 40px !important; }
  .omni-dashboard__handle, .omni-dashboard__widget-gear { min-width: 40px !important; }
  .omni-dashboard__layout-desktop { display: none; }
  .omni-dashboard__layout-mobile { display: inline; }
  .omni-dashboard__layout strong { flex-basis: 100%; }
  .omni-dashboard__layout { --omni-control-height: 40px; }
  .omni-dashboard__editor-tabs button { min-height: 40px; }
  .omni-dashboard__config-bar .omni-dashboard__mobile-panels button { min-height: 38px; }
}
@container omni-dashboard-canvas (360px <= width < ${POSITIONED_CANVAS_MIN_WIDTH}px) {
  .omni-dashboard__widget:is([data-pairing='compact'],[data-pairing='quartet']) { --omni-dashboard-column: span 1; }
}
@container omni-dashboard-canvas (640px <= width < ${POSITIONED_CANVAS_MIN_WIDTH}px) {
  .omni-dashboard__widget[data-pairing='pair'] { --omni-dashboard-column: span 1; }
}
/* Four 174px tiles and three 12px gutters, otherwise retain the two-up layout. */
@container omni-dashboard-canvas (732px <= width < ${POSITIONED_CANVAS_MIN_WIDTH}px) {
  .omni-dashboard__grid { --omni-dashboard-columns: 4; }
  .omni-dashboard__widget:is([data-pairing='compact'],[data-pairing='pair']) { --omni-dashboard-column: span 2; }
}
@container omni-dashboard-canvas (width < 700px) {
  .omni-dashboard__layout { gap: 6px; }
  .omni-dashboard__layout .omni-dashboard__sizes { flex-basis: 100%; }
  .omni-dashboard__layout .omni-dashboard__layout-done { margin-inline-start: auto; }
}
@container omni-dashboard-canvas (width < 360px) {
  .omni-dashboard__grid { --omni-dashboard-columns: 1; }
  .omni-dashboard__layout { display: grid; grid-template-columns: minmax(0, 1fr) auto; }
  .omni-dashboard__layout :is(.omni-dashboard__steps, .omni-dashboard__sizes) { grid-column: 1 / -1; }
  .omni-dashboard__layout .omni-dashboard__layout-done { grid-column: 2; grid-row: 1; }
  .omni-dashboard__layout > button:not(.omni-dashboard__layout-done) { grid-column: 1 / -1; }
  .omni-dashboard__layout .omni-dashboard__steps { justify-content: center; }
  .omni-dashboard__overview .omni-dashboard__layout { display: flex; }
  .omni-dashboard__layout .omni-dashboard__sizes { grid-template-columns: repeat(2, minmax(0,1fr)); }
  .omni-dashboard__layout .omni-dashboard__sizes button { display: flex; gap: 6px; align-items: center; }
}
@container omni-dashboard (width < 560px) {
  .omni-dashboard__toolbar { gap: 8px; margin-block-end: 0; }
  .omni-dashboard__tools, .omni-dashboard__context { width: 100%; gap: 8px; }
  .omni-dashboard__toolbar[data-studio='true'][data-editing='false'] .omni-dashboard__context > button,
  .omni-dashboard__context[data-reset='true'] > button { flex-basis: 38%; }
  .omni-dashboard__tools > button, .omni-dashboard__context > button { flex: 1 1 auto; }
  .omni-dashboard__tools[data-editing='true'] > button:nth-last-child(-n+2) { flex-basis: 35%; }
  .omni-dashboard__period { flex: 1 0 100%; }
  .omni-dashboard__period select { flex: 1; }
  .omni-dashboard__toolbar[data-editing='true'] .omni-dashboard__period { flex: 1 1 160px; }
  .omni-dashboard__title { width: 100%; justify-content: space-between; }
  .omni-dashboard__date { display: grid; flex: 1 1 130px; gap: 4px; }
  .omni-dashboard__exploration { padding: 12px; }
  .omni-dashboard__exploration-fields label { flex: 1 1 120px !important; }
  .omni-dashboard__exploration-fields button { width: 100%; }
  .omni-dashboard__library { grid-template-columns: minmax(0,1fr); gap: 8px; }
  .omni-dashboard__library button {
    grid-template-columns: 76px minmax(0,1fr); align-content: center; align-items: center;
  }
  .omni-dashboard__sample { min-height: 48px; }
  .omni-dashboard__gallery, .omni-dashboard__config-fieldset { padding: 12px !important; }
  .omni-dashboard__preview-controls { flex: 1 1 100%; }
  .omni-dashboard__preview-meta > div:first-child { width: 100%; display: flex; justify-content: space-between; align-items: baseline; }
  .omni-dashboard__options { gap: 12px; }
  .omni-dashboard__options > label:has(select) { width: 100%; }
  .omni-dashboard__option-actions { display: grid; width: 100%; grid-template-columns: repeat(auto-fit,minmax(min(134px,100%),1fr)); }
}
@container omni-dashboard (width < 420px) {
  .omni-dashboard__exploration-fields label:nth-child(-n+2) { flex-basis: 100% !important; }
  .omni-dashboard__toolbar button { padding-inline: 8px !important; }
  .omni-dashboard__toolbar button > .omni-dashboard__icon { display: none; }
  .omni-dashboard__history button > .omni-dashboard__icon { display: block; }
}
@container omni-dashboard (width < 336px) {
  .omni-dashboard__period select { padding-inline: 32px 28px; font-size: 12px; }
  .omni-dashboard__toolbar button { font-size: 12px !important; padding-inline: 6px !important; }
  .omni-dashboard__context, .omni-dashboard__tools { column-gap: 4px; }
  .omni-dashboard__config-bar .omni-dashboard__tools button { padding-inline: 8px !important; }
  .omni-dashboard .omni-dashboard__preview-controls button { padding-inline: 4px; }
  .omni-dashboard__editor-tabs { gap: 4px; }
}
@container omni-tile (width < 214px) {
  .omni-dashboard__widget-header:has(.omni-dashboard__handle) { gap: 0; }
  .omni-dashboard__widget-header .omni-dashboard__widget-title { font-size: 13px !important; }
  .omni-dashboard__widget-gear { position: absolute; inset-inline-start: 1px; bottom: 1px; }
  .omni-dashboard__grid[data-editing='true'] .omni-dashboard__widget .omni-dashboard__widget-space { padding-bottom: 40px; }
}
@media (prefers-reduced-motion: reduce) { .omni-chart-donut__figure path { transition: none; } }
`;
