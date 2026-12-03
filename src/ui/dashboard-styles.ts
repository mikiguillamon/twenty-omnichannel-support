export const dashboardStyles = `
.omni-dashboard {
  container: omni-dashboard / inline-size;
  --omni-hover: color-mix(in srgb, var(--omni-accent) 8%, transparent);
  --omni-hover-strong: color-mix(in srgb, var(--omni-accent) 14%, transparent);
}
.omni-dashboard__toolbar, .omni-dashboard__context, .omni-dashboard__tools {
  display: flex; align-items: center; flex-wrap: wrap; gap: 8px;
}
.omni-dashboard__toolbar { justify-content: space-between; gap: 12px 20px; }
.omni-dashboard__context {
  padding: 8px 0 12px; border-bottom: 1px solid var(--omni-rule);
}
.omni-dashboard__canvas { min-width: 0; container: omni-dashboard-canvas / inline-size; }
.omni-dashboard__grid { min-width: 0; }
.omni-dashboard__grid[data-editing='true'] {
  padding-bottom: 14px; align-content: start; min-height: 124px;
}
.omni-dashboard__grid[data-dragging='true'] { cursor: grabbing; }
.omni-dashboard__history { display: flex; gap: 3px; }
.omni-dashboard__history svg { display: block; }
.omni-dashboard__handle { touch-action: none; user-select: none; display: grid; place-items: center; }
.omni-dashboard__widget-header { display: flex; align-items: center; gap: 8px; }
.omni-dashboard__widget-header button:focus-visible { z-index: 1; }
.omni-dashboard__widget-space {
  display: flex; flex-direction: column; min-height: 0; min-width: 0;
  flex: 1 1 0; overflow: auto; scrollbar-width: thin;
}
.omni-dashboard__widget[data-selected='true'] {
  outline: 2px solid var(--omni-accent); outline-offset: -2px;
}
.omni-dashboard__widget[data-gesture='true'] { z-index: 2; box-shadow: 0 8px 20px #0002; }
.omni-dashboard__widget[data-gesture='true'] .omni-dashboard__handle:first-child { cursor: grabbing; }
.omni-dashboard__widget-title {
  flex: 1; min-width: 0; text-align: start; overflow-wrap: anywhere;
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden;
}
.omni-dashboard__widget-gear { display: grid; place-items: center; color: var(--omni-muted); }
.omni-dashboard__widget-header :is(button):hover:enabled, .omni-dashboard__tools button:hover:enabled {
  background-image: linear-gradient(var(--omni-hover), var(--omni-hover));
}
.omni-dashboard__layout {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  padding: 9px 10px; margin-bottom: 12px; border: 1px solid var(--omni-rule);
  background: var(--omni-panel); border-radius: 9px;
}
.omni-dashboard__layout-helper { color: var(--omni-muted); font-size: 12px; margin-bottom: 9px; }
.omni-dashboard__layout-mobile { display: none; }
.omni-dashboard__layout strong { font-size: 12px; }
.omni-dashboard__layout button { min-height: 32px; }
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
.omni-dashboard__preview-meta h3 { font-size: 14px; margin: 0; }
.omni-dashboard__preview-meta span { font-size: 11px; color: var(--omni-muted); }
.omni-dashboard__preview-plot { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.omni-dashboard__preview-plot > .omni-dashboard__widget-space { flex: 1 1 auto; }
.omni-dashboard__config-fieldset { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.omni-dashboard__config-fieldset label { display: grid; gap: 4px; min-width: 0; }
.omni-dashboard__config-fieldset summary { cursor: pointer; font-size: 13px; font-weight: 580; padding: 9px 0; }
.omni-dashboard__config-fieldset details { border-top: 1px solid var(--omni-rule); }
.omni-dashboard__config-fieldset details > div { margin-block: 4px 10px; }
.omni-dashboard__editor-tabs { display: flex; border-bottom: 1px solid var(--omni-rule); gap: 16px; }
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
.omni-chart-slot { container: omni-chart / inline-size; }
.omni-chart-kpi { display: flex; flex: 1 1 auto; min-width: 0; flex-direction: column; justify-content: center; gap: 7px; }
.omni-chart-content, .omni-chart-timeline, .omni-chart-columns {
  display: flex; flex-direction: column; min-width: 0; flex: 1 1 auto; gap: 8px;
}
.omni-chart-timeline__grid, .omni-chart-columns__grid {
  display: grid; grid-template-columns: max-content minmax(0,1fr);
  grid-template-rows: minmax(82px,1fr) auto; gap: 4px 9px; flex: 1 1 120px; min-height: 104px;
}
.omni-chart-timeline__axis, .omni-chart-columns__axis {
  position: relative; font-size: 10px; font-variant-numeric: tabular-nums; min-width: 36px;
}
.omni-chart-timeline__axis span, .omni-chart-columns__axis span { position: absolute; inset-inline-end: 0; }
.omni-chart-timeline__axis span { transform: translateY(-50%); }
.omni-chart-columns__axis span { transform: translateY(50%); }
.omni-chart-timeline { color: var(--omni-muted); }
.omni-chart-timeline__plot { position: relative; min-width: 0; border-radius: 3px; }
.omni-chart-timeline__plot:focus-visible { outline: 2px solid var(--omni-accent); outline-offset: 3px; }
.omni-chart-timeline__plot svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; overflow: visible; }
.omni-chart-timeline__dates, .omni-chart-columns__labels {
  grid-column: 2; grid-row: 2; gap: 5px;
  min-width: 0; font-size: 11px; line-height: 1.4; color: var(--omni-muted);
}
.omni-chart-timeline__dates { position: relative; height: 17px; font-variant-numeric: tabular-nums; }
.omni-chart-timeline__dates span {
  position: absolute; min-width: 0; max-width: 34%; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; transform: translateX(-50%);
}
.omni-chart-timeline__dates span[data-edge='start'] { transform: none; }
.omni-chart-timeline__dates span[data-edge='end'] { transform: translateX(-100%); }
.omni-chart-columns__labels span { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.omni-chart-timeline__targets { position: absolute; inset: 0; cursor: crosshair; }
.omni-chart-timeline__targets > span { position: absolute; inset-block: 0; }
.omni-chart-tooltip:not([hidden]) {
  --omni-tooltip-width: min(154px, calc(100% - 8px));
  position: absolute; display: grid; gap: 3px; width: var(--omni-tooltip-width);
  z-index: 1; pointer-events: none; box-sizing: border-box;
  background: var(--omni-panel); color: var(--omni-foreground); border: 1px solid var(--omni-rule);
  border-radius: 8px; padding: 8px 10px; box-shadow: 0 3px 14px #0002; overflow-wrap: anywhere;
}
.omni-chart-tooltip[hidden] { display: none; }
.omni-chart-tooltip__date { font-size: 11px; line-height: 1.35; color: var(--omni-muted); }
.omni-chart-tooltip__value { display: flex; gap: 7px; align-items: center; font-size: 17px; line-height: 1.25; font-variant-numeric: tabular-nums; }
.omni-chart-tooltip__value .omni-chart-swatch { flex: 0 0 7px; }
.omni-chart-sr { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.omni-chart-empty { display: grid; flex: 1 1 auto; place-items: center; min-height: 64px; text-align: center; font-size: 12px; color: var(--omni-muted); }
.omni-chart-target { color: var(--omni-muted); font-size: 11px; margin-inline-start: auto; }
.omni-chart-point { position: absolute; width: 5px; height: 5px; border-radius: 50%; pointer-events: none; transform: translate(-50%,-50%); }
.omni-chart-point--active { width: 10px; height: 10px; border: 2px solid; background: var(--omni-panel); box-shadow: 0 0 0 2px var(--omni-panel); box-sizing: border-box; }
.omni-chart-donut { display: grid; align-content: center; gap: 9px; flex: 1 1 auto; min-width: 0; }
.omni-chart-donut__main { display: grid; grid-template-columns: minmax(98px, .9fr) minmax(140px, 1fr); align-items: center; gap: 12px; }
.omni-chart-donut__main:has(> :only-child) { grid-template-columns: 1fr; }
.omni-chart-donut__figure { width: min(100%, 184px); aspect-ratio: 1; position: relative; justify-self: center; }
.omni-chart-donut__figure path { transition: opacity .16s ease-out; cursor: crosshair; }
.omni-chart-donut__center {
  position: absolute; inset: 26% 14%; display: grid; align-content: center; justify-items: center;
  pointer-events: none; text-align: center; gap: 3px; font-variant-numeric: tabular-nums;
}
.omni-chart-donut__center strong { font-size: clamp(16px, 6cqi, 25px); letter-spacing: -.025em; }
.omni-chart-donut__center span { font-size: 10px; }
.omni-chart-donut__center :is(strong,span) { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.omni-chart-donut__legend { display: grid; gap: 1px; min-width: 0; }
.omni-chart-donut__key {
  display: grid; grid-template-columns: 7px minmax(0,1fr) auto; gap: 7px; align-items: center; min-width: 0;
  border-radius: 5px; padding: 2px 6px; font-size: 11px; font-variant-numeric: tabular-nums;
}
.omni-chart-donut__key[data-highlight='true'] { background: var(--omni-hover); }
.omni-chart-swatch { width: 7px; height: 7px; border-radius: 50%; }
.omni-chart-donut__remainder { font-size: 11px; color: var(--omni-muted); }
.omni-chart-donut__remainder summary { cursor: pointer; padding: 2px 0; }
.omni-chart-ranking { display: grid; align-content: start; min-width: 0; gap: 6px; }
.omni-chart-ranking__row {
  display: grid; grid-template-columns: minmax(54px,.7fr) minmax(0,1.3fr);
  align-items: center; width: 100%; min-width: 0; gap: 6px 12px; font: inherit; font-size: 12px;
  text-align: start; color: inherit; padding: 6px 4px; border: 0; background: transparent; border-radius: 5px;
}
.omni-chart-ranking__row--action { cursor: pointer; }
.omni-chart-ranking__row--action:hover { background: var(--omni-hover); }
.omni-chart-ranking__name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.omni-chart-ranking__tracks { min-width: 0; display: grid; gap: 3px; }
.omni-chart-ranking__track-group { display: grid; grid-template-columns: minmax(0,1fr) auto; align-items: center; gap: 6px; min-width: 0; }
.omni-chart-ranking__track-group > span:first-child:not(.omni-chart-ranking__track) { grid-column: 1 / -1; overflow-wrap: anywhere; }
.omni-chart-ranking__track { position: relative; height: 9px; min-width: 0; border-radius: 3px; }
.omni-chart-ranking__bar { position: absolute; height: 100%; top: 50%; transform: translateY(-50%); border-radius: 3px; }
.omni-chart-ranking__mark { position: absolute; top: 50%; transform: translate(-50%,-50%); width: 6px; height: 6px; border-radius: 50%; }
.omni-chart-ranking > :last-child:not(.omni-chart-ranking__row) { margin-top: 5px; }
.omni-chart-columns__axis { color: var(--omni-muted); }
.omni-chart-columns__plot { display: grid; min-width: 0; position: relative; align-items: stretch; }
.omni-chart-columns__rule { position: absolute; inset-inline: 0; border-top: 1px solid; pointer-events: none; }
.omni-chart-columns__bars { display: flex; position: relative; min-width: 0; padding: 0; border: 0; border-radius: 3px; background: transparent; }
button.omni-chart-columns__bars { cursor: pointer; }
button.omni-chart-columns__bars:is(:hover,[aria-pressed='true']) { background: var(--omni-hover-strong); }
.omni-chart-columns__labels { display: grid; gap: 4px; }
@container omni-chart (width <= 550px) {
  .omni-chart-timeline__dates span[data-minor='true'] { display: none; }
}
@container omni-chart (width <= 315px) {
  .omni-chart-donut__main { grid-template-columns: minmax(0,1fr); gap: 4px; }
  .omni-chart-donut__figure { width: min(100%, 126px); }
  .omni-chart-ranking__row { grid-template-columns: minmax(48px,.9fr) minmax(0,1.1fr); gap: 6px; }
  .omni-chart-timeline__dates span[data-edge='inside'] { display: none; }
  .omni-chart-timeline__dates span[data-edge='inside']:only-child { display: block; }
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
@container omni-dashboard-canvas (width <= 800px) {
  .omni-dashboard__grid:not([data-editing='true']) { --omni-dashboard-columns: 2; --omni-dashboard-auto-rows: auto; }
  .omni-dashboard__grid:not([data-editing='true']) > .omni-dashboard__widget { --omni-dashboard-column: span 1; --omni-dashboard-row: auto; --omni-dashboard-min-height: var(--omni-dashboard-widget-height); }
  .omni-dashboard__grid:not([data-editing='true']) > .omni-dashboard__widget[data-wide='true'] { --omni-dashboard-column: span 2; }
}
@container omni-dashboard-canvas (width <= 520px) {
  .omni-dashboard__grid[data-editing] { --omni-dashboard-columns: 1; --omni-dashboard-auto-rows: auto; }
  .omni-dashboard__grid[data-editing] > .omni-dashboard__widget[data-wide] { --omni-dashboard-column: span 1; --omni-dashboard-row: auto; --omni-dashboard-min-height: var(--omni-dashboard-widget-height); }
  .omni-dashboard__widget-space { overflow: visible; flex-basis: auto; }
  .omni-dashboard__handle { touch-action: manipulation; }
  .omni-dashboard__layout-desktop { display: none; }
  .omni-dashboard__layout-mobile { display: inline; }
}
@media (prefers-reduced-motion: reduce) { .omni-chart-donut__figure path { transition: none; } }
`;
