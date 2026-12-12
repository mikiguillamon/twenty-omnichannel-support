import { POSITIONED_CANVAS_MIN_WIDTH } from '../lib/dashboard-canvas.ts';

export const dashboardStyles = `
.omni-dashboard__icon { color: var(--omni-icon-color, currentColor); }
.omni-dashboard {
  container: omni-dashboard / inline-size;
  --omni-hover: color-mix(in srgb, var(--omni-accent) 7%, transparent);
  --omni-hover-strong: color-mix(in srgb, var(--omni-accent) 14%, transparent);
}
.omni-dashboard__toolbar, .omni-dashboard__context, .omni-dashboard__tools {
  display: flex; align-items: center; flex-wrap: wrap; gap: 8px;
}
.omni-dashboard__toolbar { justify-content: space-between; gap: 12px 20px; overflow-wrap: anywhere; }
.omni-dashboard__tools, .omni-dashboard__context > *, .omni-dashboard__context label { min-width: 0; max-width: 100%; }
.omni-dashboard__tools:empty { display: none; }
.omni-dashboard__context { padding: 4px 0 12px; }
.omni-dashboard__period {
  display: inline-flex; gap: 7px; align-items: center; padding-inline-start: 10px;
  min-height: 36px; border: 1px solid var(--omni-rule); border-radius: 7px;
  background: var(--omni-panel); color: var(--omni-muted);
}
.omni-dashboard__period select { min-width: 0; border: 0 !important; color: var(--omni-foreground) !important; }
.omni-dashboard__date { display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--omni-muted); }
.omni-dashboard__date input { width: auto !important; min-width: 0; max-width: 100%; }
.omni-dashboard__compare-toggle[aria-pressed='true'], .omni-dashboard__preview-controls button[aria-pressed='true'] {
  color: var(--omni-accent) !important; background: var(--omni-hover) !important; border-color: var(--omni-accent) !important;
}
.omni-dashboard__canvas { min-width: 0; container: omni-dashboard-canvas / inline-size; }
.omni-dashboard__grid { min-width: 0; }
.omni-dashboard__grid[data-editing='true'] {
  padding-bottom: 14px; align-content: start; min-height: 124px;
}
.omni-dashboard__grid[data-dragging='true'] { cursor: grabbing; }
.omni-dashboard__widget, .omni-dashboard__preview-plot { container: omni-tile / inline-size; }
.omni-dashboard__history { display: flex; gap: 3px; }
.omni-dashboard__history svg { display: block; }
.omni-dashboard__handle { touch-action: none; user-select: none; display: grid; place-items: center; }
.omni-dashboard__tile-heading { font-weight: 630; line-height: 1.35; }
.omni-dashboard__widget-header { display: flex; align-items: center; gap: 6px; }
.omni-dashboard__widget-header > .omni-dashboard__tile-heading { width: 100%; }
.omni-dashboard__grid[data-editing='false'] > .omni-dashboard__widget, .omni-dashboard__preview-plot {
  overflow: auto !important; scrollbar-width: thin;
}
.omni-dashboard__grid[data-editing='false'] .omni-dashboard__widget-space, .omni-dashboard__preview-plot > .omni-dashboard__widget-space { flex: 1 0 auto; }
.omni-dashboard__widget-header button:focus-visible { z-index: 1; }
.omni-dashboard__widget-space {
  display: flex; flex-direction: column; min-height: 0; min-width: 0;
  flex: 1 1 0; overflow: auto; scrollbar-width: thin;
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
.omni-dashboard__widget[data-gesture='true'] { z-index: 2; box-shadow: 0 8px 20px #0002; }
.omni-dashboard__widget[data-gesture='true'] .omni-dashboard__handle:first-child { cursor: grabbing; }
.omni-dashboard__widget-title {
  flex: 1; min-width: 0; text-align: start; overflow-wrap: anywhere; appearance: none;
}
.omni-dashboard__widget-title > span {
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
  line-height: 1.25; max-height: 2.5em; overflow: hidden;
}
.omni-dashboard__widget-gear { display: grid; place-items: center; color: var(--omni-muted); }
.omni-dashboard__widget-header :is(button):hover:enabled, .omni-dashboard__tools button:hover:enabled {
  background-image: linear-gradient(var(--omni-hover), var(--omni-hover));
}
.omni-dashboard__layout {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12px;
  padding: 9px 10px; margin-bottom: 12px; border: 1px solid var(--omni-rule);
  background: var(--omni-panel); border-radius: 9px; max-height: 45dvh; overflow: auto;
}
.omni-dashboard__layout-helper { color: var(--omni-muted); font-size: 12px; margin-bottom: 9px; }
.omni-dashboard__layout-mobile { display: none; }
.omni-dashboard__layout strong { flex: 1 1 110px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.omni-dashboard__layout button, .omni-dashboard__sizes button {
  min-height: 36px; min-width: 36px; padding: 6px 9px; border-radius: 7px;
  border: 1px solid var(--omni-rule); background: var(--omni-panel); color: inherit;
  font: inherit; font-size: 12px; font-weight: 550; cursor: pointer;
}
.omni-dashboard__steps { display: flex; align-items: center; gap: 6px; font-variant-numeric: tabular-nums; }
.omni-dashboard__sizes {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px;
  min-width: 0; flex: 2 1 340px;
}
.omni-dashboard__sizes button { display: grid; place-content: center; gap: 3px; padding: 6px 2px; min-height: 48px; }
.omni-dashboard__dimensions { font-size: 11px; font-variant-numeric: tabular-nums; color: var(--omni-muted); font-weight: 450; }
.omni-dashboard__layout button:enabled:hover, .omni-dashboard__sizes button:hover { background: var(--omni-hover); }
.omni-dashboard__sizes button[aria-pressed='true'], .omni-dashboard__layout .omni-dashboard__layout-done {
  background: var(--omni-hover); color: var(--omni-accent); border-color: currentColor;
}
.omni-dashboard__sizes button[aria-pressed='true'] .omni-dashboard__dimensions { color: inherit; }
.omni-dashboard__config-fieldset .omni-dashboard__sizes { flex: none; grid-template-columns: repeat(2,minmax(0,1fr)); }
.omni-dashboard__config-fieldset .omni-dashboard__sizes button { min-height: 44px; }
.omni-dashboard__config {
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(260px, 360px);
  align-items: start; gap: clamp(14px, 2vw, 26px); min-width: 0;
}
.omni-dashboard__config-bar {
  display: flex; justify-content: space-between; align-items: center;
  flex-wrap: wrap; gap: 10px; padding: 0 0 14px; border-bottom: 1px solid var(--omni-rule);
}
.omni-dashboard__mobile-panels { display: none; }
.omni-dashboard__config-preview {
  min-width: 0; display: grid; align-content: start; gap: 12px; position: sticky; top: 8px;
}
.omni-dashboard__preview-meta { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 5px 12px; }
.omni-dashboard__preview-meta h3 { font-size: 15px; margin: 0 0 3px; }
.omni-dashboard__preview-controls { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.omni-dashboard__preview-plot[data-width='compact'] { width: min(100%, 340px); justify-self: center; }
@container omni-dashboard (width >= ${POSITIONED_CANVAS_MIN_WIDTH}px) {
  .omni-dashboard__preview-plot[data-width='canvas'] {
    width: min(100%, var(--omni-preview-width)); height: var(--omni-preview-height); justify-self: center;
  }
}
.omni-dashboard__config-fieldset .omni-dashboard__comparison-field {
  display: flex; align-items: flex-start; gap: 8px; padding: 9px;
  font-size: 12px; border-radius: 7px; background: var(--omni-hover);
}
.omni-dashboard__comparison-field input { margin-top: 2px; accent-color: var(--omni-accent); }
.omni-dashboard__comparison-field small { display: block; margin-top: 4px; color: var(--omni-muted); font-size: 11px; }
.omni-dashboard__preview-meta span { font-size: 11px; color: var(--omni-muted); }
.omni-dashboard__preview-plot { display: flex; flex-direction: column; min-width: 0; min-height: var(--omni-dashboard-min-height, 0); }
.omni-dashboard__preview-plot:not([data-width='canvas']) { min-height: min(360px, var(--omni-preview-height)); }
.omni-dashboard__config-fieldset { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.omni-dashboard__config-fieldset label { display: grid; gap: 4px; min-width: 0; }
.omni-dashboard__config-fieldset :is(select,input,textarea) { min-width: 0; }
.omni-dashboard__config-fieldset select { min-height: 34px; }
.omni-dashboard__analysis-metric {
  display: grid; gap: 8px; min-width: 0; padding: 10px;
  border: 1px solid var(--omni-rule); border-radius: 7px;
}
.omni-dashboard__analysis-metric > div { min-width: 0; }
.omni-dashboard__analysis-hint { font-size: 11px; line-height: 1.5; margin: -5px 0 0; color: var(--omni-muted); }
.omni-dashboard__config-fieldset summary { cursor: pointer; font-size: 13px; font-weight: 580; padding: 9px 0; }
.omni-dashboard__config-fieldset details { border-top: 1px solid var(--omni-rule); }
.omni-dashboard__config-fieldset details > div { margin-block: 4px 10px; }
.omni-dashboard__editor-tabs { display: flex; border-bottom: 1px solid var(--omni-rule); gap: 12px; }
.omni-dashboard__editor-tabs button { font: inherit; font-size: 13px; font-weight: 550; cursor: pointer; color: inherit; background: transparent; padding: 8px 0; border: 0; border-bottom: 2px solid transparent; }
.omni-dashboard__editor-tabs button[aria-pressed='true'] { color: var(--omni-accent); border-color: currentColor; }
.omni-dashboard__library { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(150px,100%),1fr)); gap: 10px; }
.omni-dashboard__library button:hover:enabled { border-color: var(--omni-accent) !important; background: var(--omni-hover) !important; }
.omni-dashboard__library svg { width: 100%; max-height: 52px; }
.omni-dashboard__filter-editor { display: grid; gap: 12px; }
.omni-dashboard__filter-field { display: grid; gap: 5px; min-width: 0; }
.omni-dashboard__filter-mode { display: flex; gap: 6px; align-items: center; justify-content: center; }
.omni-dashboard__filter-mode input { margin: 0; }
.omni-dashboard :is(button,input,select,summary):focus-visible { outline: 2px solid var(--omni-accent); outline-offset: 2px; }
.omni-dashboard :is(button, input, select):disabled { cursor: default; opacity: .58; }
.omni-chart-slot { container: omni-chart / inline-size; overflow-wrap: anywhere; }
.omni-widget-pager { container: omni-pager / inline-size; min-width: 0; font-variant-numeric: tabular-nums; }
.omni-widget-pager button { display: grid; place-items: center; padding: 3px 8px; min-height: 32px; min-width: 32px; }
.omni-widget-pager button svg { display: none; }
@container omni-pager (width < 265px) {
  .omni-widget-pager button { padding: 3px; }
  .omni-widget-pager button svg { display: block; }
  .omni-widget-pager button span { display: none; }
}
.omni-chart-kpi { display: flex; flex: 1 1 auto; min-width: 0; flex-direction: column; justify-content: center; gap: 7px; }
.omni-chart-metric { display: flex; flex-wrap: wrap; align-items: baseline; gap: 5px 12px; min-width: 0; }
.omni-chart-metric__value {
  line-height: 1.12; font-weight: 650; letter-spacing: -.035em; font-variant-numeric: tabular-nums; overflow-wrap: anywhere;
}
.omni-chart-metric__value[data-missing='true'] { color: var(--omni-muted); font-size: 15px !important; letter-spacing: 0; }
.omni-chart-comparison {
  display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px 7px;
  color: var(--omni-muted); font-size: 11px; font-variant-numeric: tabular-nums;
}
.omni-chart-kpi[data-align='center'] .omni-chart-comparison { justify-content: center; }
.omni-chart-kpi[data-align='right'] .omni-chart-comparison { justify-content: flex-end; }
.omni-chart-comparison__value {
  display: inline-flex; align-items: center; gap: 3px; padding: 3px 6px;
  color: var(--omni-accent); background: var(--omni-hover); border-radius: 5px; line-height: 1.2;
}
.omni-chart-comparison__value svg { width: 12px; height: 12px; }
.omni-chart-change-note { color: var(--omni-muted); font-size: 11px; }
.omni-chart-content, .omni-chart-timeline, .omni-chart-columns {
  display: flex; flex-direction: column; min-width: 0; flex: 1 1 auto; gap: 8px;
}
.omni-chart-timeline__grid, .omni-chart-columns__grid {
  display: grid; grid-template-columns: max-content minmax(0,1fr);
  grid-template-rows: minmax(82px,1fr) auto; gap: 4px 9px; flex: 1 1 120px; min-height: 104px;
}
.omni-chart-timeline__axis, .omni-chart-columns__axis {
  display: grid; position: relative; font-size: 10px; font-variant-numeric: tabular-nums; min-width: 30px;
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
.omni-chart-period-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 14px; font-size: 11px; }
.omni-chart-period-legend span { display: inline-flex; gap: 6px; align-items: center; }
.omni-chart-period-legend i { width: 13px; border-top: 2px solid; }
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
.omni-chart-donut { display: grid; align-content: center; gap: 9px; flex: 1 1 auto; min-width: 0; }
.omni-chart-donut__main {
  position: relative; display: grid; grid-template-columns: minmax(94px,.8fr) minmax(156px,1.2fr);
  align-items: center; gap: 8px; min-width: 0;
}
.omni-chart-donut__main:not(:has(.omni-chart-donut__legend)) { grid-template-columns: 1fr; }
.omni-chart-donut__figure { width: min(100%, 226px); container: omni-donut / inline-size; position: relative; justify-self: center; }
.omni-chart-donut__figure path { transition: opacity .16s ease-out; cursor: crosshair; }
.omni-chart-donut__center {
  position: absolute; inset: 26% 14%; display: grid; align-content: center; justify-items: center;
  pointer-events: none; text-align: center; gap: 3px; font-variant-numeric: tabular-nums;
  container-type: inline-size; grid-template-columns: minmax(0,1fr);
}
.omni-chart-donut__center strong { font-weight: 650; letter-spacing: -.035em; }
.omni-chart-donut__center span { color: var(--omni-muted); font-size: 10px; }
.omni-chart-donut__center :is(strong,span) { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.omni-chart-donut__center[data-length='long'] { position: static; }
.omni-chart-donut__center[data-length='long'] strong { white-space: normal; }
@container omni-donut (width < 144px) {
  .omni-chart-donut__center[data-length='medium'] { position: static; }
}
.omni-chart-donut__legend { container: omni-legend / inline-size; display: grid; gap: 1px; min-width: 0; }
.omni-chart-donut__key {
  display: flex; gap: 2px; align-items: center; min-width: 0;
  border-radius: 6px; font-size: 11px; font-variant-numeric: tabular-nums;
}
.omni-chart-donut__key[data-highlight='true'] { background: var(--omni-hover); }
.omni-chart-donut__inspect {
  display: grid; grid-template-columns: 7px minmax(0,1fr) fit-content(56%); align-items: center;
  flex: 1; min-width: 0; gap: 6px; cursor: pointer; color: inherit; font: inherit;
  background: transparent; border: 0; text-align: start; padding: 6px; min-height: 32px;
}
.omni-chart-donut__label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.omni-chart-donut__values {
  grid-column: 3; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 2px 6px;
  font-variant-numeric: tabular-nums; line-height: 1.25;
}
.omni-chart-donut__values:nth-child(2) { grid-column: 2 / -1; }
.omni-chart-donut__share { color: var(--omni-muted); }
@container omni-legend (width < 236px) {
  .omni-chart-donut__inspect { grid-template-columns: 7px minmax(0,1fr); row-gap: 2px; padding: 4px; }
  .omni-chart-donut__values { grid-column: 2; justify-content: flex-start; }
}
.omni-chart-donut__filter {
  display: grid; place-items: center; width: 27px; min-height: 28px; padding: 2px; cursor: pointer;
  background: transparent; border: 0; color: var(--omni-muted); border-radius: 5px;
}
.omni-chart-donut__filter:hover { background: var(--omni-hover-strong); color: var(--omni-accent); }
.omni-chart-swatch { width: 7px; height: 7px; border-radius: 50%; }
.omni-chart-donut__remainder { font-size: 11px; color: var(--omni-muted); }
.omni-chart-donut__remainder summary { cursor: pointer; padding: 2px 0; }
.omni-chart-ranking { container: omni-ranking / inline-size; position: relative; display: grid; align-content: start; min-width: 0; gap: 6px; }
.omni-chart-ranking__row {
  display: grid; grid-template-columns: minmax(54px,.7fr) minmax(0,1.3fr);
  align-items: center; width: 100%; min-width: 0; gap: 6px 12px; font: inherit; font-size: 12px;
  text-align: start; color: inherit; padding: 7px 4px; border: 0; background: transparent; border-radius: 5px;
}
.omni-chart-ranking__row, .omni-chart-stacked__row, .omni-chart-columns__bars, .omni-chart-heatmap__cell, .omni-chart-metric__inspect { cursor: pointer; }
.omni-chart-ranking__row[data-inspecting='true'], .omni-chart-stacked__row[data-inspecting='true'] { background: var(--omni-hover); }
.omni-chart-ranking__name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.omni-chart-ranking__tracks { min-width: 0; display: grid; gap: 3px; }
.omni-chart-ranking__tracks:first-child { grid-column: 1 / -1; }
.omni-chart-ranking__track-group { display: grid; grid-template-columns: minmax(0,1fr) auto; align-items: center; gap: 6px; min-width: 0; }
.omni-chart-ranking__track-group > span:first-child:not(.omni-chart-ranking__track) { grid-column: 1 / -1; overflow-wrap: anywhere; }
.omni-chart-ranking__track-group > .omni-chart-ranking__track + span { width: clamp(62px,20cqi,110px); text-align: end; }
.omni-chart-ranking__track { position: relative; height: 8px; min-width: 0; border-radius: 3px; }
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
  flex: 1 1 auto; min-height: 0; max-height: 380px; overflow: auto; overscroll-behavior: contain;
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
  overflow: hidden; overflow-wrap: anywhere; contain: inline-size; min-width: 46px;
}
.omni-chart-columns__values { display: grid; gap: 5px; margin-bottom: 2px; }
.omni-chart-columns__value {
  color: var(--omni-foreground); font-size: 12px; font-variant-numeric: tabular-nums;
  white-space: nowrap; min-width: 30px;
}
.omni-chart-analysis { display: flex; flex: 1 1 auto; flex-direction: column; min-width: 0; gap: 12px; }
.omni-chart-analysis__note { font-size: 11px; line-height: 1.5; color: var(--omni-muted); }
.omni-chart-analysis__cards, .omni-chart-analysis__panels { display: grid; gap: 14px; }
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
@container omni-chart (274px <= width < 562px) {
  .omni-chart-analysis__cards:has(> :nth-child(4):last-child) { grid-template-columns: repeat(2,minmax(0,1fr)); }
}
@container omni-chart (width <= 315px) {
  .omni-chart-timeline__dates span { max-width: 45%; }
  .omni-chart-timeline__dates span[data-edge='inside'] { display: none; }
  .omni-chart-timeline__dates span[data-edge='inside']:only-child { display: block; }
  .omni-chart-heatmap__cells { grid-template-columns: repeat(4,minmax(0,1fr)); }
}
@container omni-chart (width < 260px) {
  .omni-chart-donut__main { grid-template-columns: minmax(0,1fr); gap: 4px; }
  .omni-chart-donut__figure { width: min(100%, 144px); }
}
@container omni-chart (260px <= width < 330px) {
  .omni-chart-donut__figure:has(.omni-chart-donut__center[data-length='long']):has(+ .omni-chart-donut__legend) { display: contents; }
  .omni-chart-donut__figure:has(+ .omni-chart-donut__legend) .omni-chart-donut__center[data-length='long'] { grid-column: 1 / -1; grid-row: 2; }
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
@media (pointer: coarse) {
  .omni-widget-pager button, .omni-chart-donut__filter { min-height: 40px; min-width: 40px; }
  .omni-chart-donut__inspect, .omni-chart-ranking__row, .omni-chart-stacked__row { min-height: 40px; }
}
@container omni-dashboard (width <= 730px) {
  .omni-dashboard__config { grid-template-columns: minmax(0,1fr); }
  .omni-dashboard__config-preview { position: static; }
  .omni-dashboard__config[data-panel='fields'] .omni-dashboard__config-preview,
  .omni-dashboard__config[data-panel='preview'] .omni-dashboard__config-fieldset { display: none; }
  .omni-dashboard__config-bar { position: sticky; top: 0; z-index: 3; background: var(--omni-bg); }
  .omni-dashboard__mobile-panels { display: grid; width: 100%; gap: 5px; grid-template-columns: repeat(2,1fr); }
  .omni-dashboard__mobile-panels button[aria-pressed='true'] { background: var(--omni-hover-strong) !important; color: var(--omni-accent) !important; }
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
  .omni-dashboard__widget-space { flex-basis: auto; max-height: max(440px, 75dvh); }
  .omni-dashboard__handle { touch-action: manipulation; cursor: pointer !important; }
  .omni-dashboard__widget-header button, .omni-dashboard__handle { min-height: 40px !important; }
  .omni-dashboard__handle, .omni-dashboard__widget-gear { min-width: 40px !important; }
  .omni-dashboard__layout-desktop { display: none; }
  .omni-dashboard__layout-mobile { display: inline; }
  .omni-dashboard__layout strong { flex-basis: 100%; }
  .omni-dashboard__layout button, .omni-dashboard__tools button, .omni-dashboard__context button,
  .omni-dashboard__config-bar button, .omni-dashboard__config-fieldset :is(select,button) { min-height: 40px !important; }
}
@container omni-dashboard-canvas (360px <= width < ${POSITIONED_CANVAS_MIN_WIDTH}px) {
  .omni-dashboard__widget[data-pairing='compact'] { --omni-dashboard-column: span 1; }
}
@container omni-dashboard-canvas (640px <= width < ${POSITIONED_CANVAS_MIN_WIDTH}px) {
  .omni-dashboard__widget[data-pairing='pair'] { --omni-dashboard-column: span 1; }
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
  .omni-dashboard__layout .omni-dashboard__sizes { grid-template-columns: repeat(2, minmax(0,1fr)); }
  .omni-dashboard__layout .omni-dashboard__sizes button { display: flex; gap: 6px; align-items: center; }
}
@container omni-dashboard (width < 480px) {
  .omni-dashboard__tools[data-editing='true'] { width: 100%; }
  .omni-dashboard__tools[data-editing='true'] > button { flex: 1 0 auto; }
  .omni-dashboard__tools[data-editing='true'] > button:nth-last-child(-n+2) { flex-basis: 35%; }
  .omni-dashboard__period { flex: 1 0 100%; box-sizing: border-box; }
  .omni-dashboard__period select { flex: 1; min-height: 40px !important; }
  .omni-dashboard__context { padding-block: 0 4px; }
  .omni-dashboard__context > button, .omni-dashboard__context > section:has(button:only-child[aria-expanded='false']),
  .omni-dashboard__context button[aria-expanded='false'] { flex-grow: 1; }
  .omni-dashboard__editor-tabs { gap: 10px; }
  .omni-dashboard__tools { gap: 6px; }
}
@container omni-tile (width < 196px) {
  .omni-dashboard__widget-header:has(.omni-dashboard__handle) { flex-wrap: wrap; justify-content: space-between; gap: 0; }
  .omni-dashboard__widget-header .omni-dashboard__widget-title { order: 1; flex-basis: 100%; min-height: 0 !important; }
}
@media (prefers-reduced-motion: reduce) { .omni-chart-donut__figure path { transition: none; } }
`;
