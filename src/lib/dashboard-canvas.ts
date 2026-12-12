import {
  GRID_COLUMNS, MAX_LAYOUT_ROWS, isDataWidget, layoutDashboard, layoutWidgetRows,
  moveDashboardWidgetTo, resizePositionedWidget, sizeWidgetDraft,
  type Dashboard, type DashboardWidget, type WidgetKind,
} from './dashboard-model.ts';

export const GRID_ROW_HEIGHT = 60;
export const GRID_GAP = 12;
export const POSITIONED_CANVAS_MIN_WIDTH = 960;
export type CanvasAction = 'move' | 'resize';

// Size choices are ordinary grid coordinates. Existing dashboards, including
// custom sizes between the presets, do not need a new persisted layout.
const sizes = (...pairs: [number, number][]) => pairs.map(([width, height]) => ({ width, height }));
const metricSizes = sizes([3, 2], [4, 3], [6, 3], [12, 4]);
const chartSizes = sizes([4, 5], [6, 5], [8, 6], [12, 7]);
const listSizes = sizes([4, 5], [6, 5], [8, 7], [12, 9]);
const textSizes = sizes([4, 3], [6, 3], [8, 4], [12, 5]);
const presets = {
  kpi: metricSizes, shortcut: sizes([3, 2], [6, 2], [8, 3], [12, 3]),
  text: textSizes, links: sizes([4, 3], [6, 3], [8, 5], [12, 7]),
  line: chartSizes, area: chartSizes, hour: chartSizes, donut: chartSizes,
  bar: listSizes, table: listSizes, answers: listSizes,
  analysis: sizes([4, 5], [6, 5], [8, 7], [12, 8]),
} satisfies Record<WidgetKind, ReturnType<typeof sizes>>;

export function widgetSizePresets(kind: WidgetKind) {
  return presets[kind];
}

type Pairing = 'single' | 'pair' | 'compact' | 'quartet';
const group = (kind: WidgetKind) => kind === 'kpi' ? 'metric' : isDataWidget(kind) ? 'chart' : 'content';
const fitsPhonePair = (widget: DashboardWidget) => widget.kind === 'kpi' && widget.width <= 4
  && (widget.appearance?.showTitle === false || widget.title.length <= 28)
  && (widget.appearance?.visibility?.subtitle === false || (widget.appearance?.subtitle?.length ?? 0) <= 40);

/** Match adjacent tiles on the same row. An orphan takes the entire line,
 * so a later widget never jumps ahead or stretches a short metric into a chart. */
export function responsivePairs(ordered: readonly DashboardWidget[]): Pairing[] {
  const result = Array<Pairing>(ordered.length).fill('single');
  for (let i = 0; i + 1 < ordered.length; i++) {
    const a = ordered[i], b = ordered[i + 1];
    if (a.position?.y !== b.position?.y || Math.max(a.width, b.width) > 6 ||
        group(a.kind) !== group(b.kind) || Math.abs(a.height - b.height) > 2) continue;
    // A tablet can keep a full desktop row of four small KPIs. Never merge
    // different rows, or stretch shorter cards to match a much taller one.
    if (i + 3 < ordered.length && ordered[i + 3].position?.y === a.position?.y) {
      const row = ordered.slice(i, i + 4);
      const heights = row.map(widget => widget.height);
      if (row.every(fitsPhonePair) && Math.max(...heights) - Math.min(...heights) <= 2) {
        result.fill('quartet', i, i + 4);
        i += 3;
        continue;
      }
    }
    result[i] = result[i + 1] = fitsPhonePair(a) && fitsPhonePair(b) ? 'compact' : 'pair';
    i++;
  }
  return result;
}

export function canvasOrder(widgets: readonly DashboardWidget[]): DashboardWidget[] {
  return [...widgets].sort((a,b)=>a.position!.y-b.position!.y||a.position!.x-b.position!.x);
}

// Repack only when the current coordinates already follow automatic rows.
// In freeform layouts the original collision resolver honours manual offsets.
export function resizeCanvasWidget(base: Dashboard, id: string, width: number, height: number): Dashboard {
  const ordered = canvasOrder(layoutDashboard(base).widgets);
  if (layoutWidgetRows(ordered, group).some((item, i) => item !== ordered[i])) {
    return resizePositionedWidget(base, id, width, height);
  }
  const resized = ordered.map(item => item.id === id ? sizeWidgetDraft(item, width, height) : item);
  const byId = new Map(layoutWidgetRows(resized, group).map(item => [item.id, item]));
  return { ...base, widgets: base.widgets.map(item => byId.get(item.id)!) };
}

export function stepCanvasWidget(base: Dashboard, id: string, direction: -1 | 1): Dashboard {
  const sorted=canvasOrder(layoutDashboard(base).widgets);
  const index=sorted.findIndex(w=>w.id===id), next=index+direction;
  if(index<0||next<0||next>=sorted.length)return base;
  const current=sorted[index],target=sorted[next];
  sorted[index]={...target,position:current.position};
  sorted[next]={...current,position:target.position};
  const swapped=layoutDashboard({...base,widgets:sorted},id);
  if(canvasOrder(swapped.widgets).every((w,i)=>w.id===sorted[i].id))return swapped;
  // Unequal footprints can displace a third widget ahead of the moved pair.
  // Reflow in the requested reading order when the original slots cannot fit them.
  return layoutDashboard({...base,widgets:sorted.map(w=>({...w,position:undefined}))});
}

/** Target the upper-left cell to place a widget, or its inclusive lower-right cell to resize it. */
export function canvasActionAtCell(base: Dashboard, id: string, action: CanvasAction, column: number, row: number): Dashboard {
  const widget = base.widgets.find(item => item.id === id);
  if (!widget?.position) return base;
  if (action === 'move') return moveDashboardWidgetTo(base, id, column, row);
  return resizePositionedWidget(base, id, Math.min(column, GRID_COLUMNS-1) - widget.position.x + 1,
    Math.min(row, MAX_LAYOUT_ROWS-1) - widget.position.y + 1);
}

export function previewCanvasDrag(base: Dashboard, id: string, action: CanvasAction, dx: number, dy: number, width: number): Dashboard {
  const widget = base.widgets.find(item => item.id === id);
  if (!widget?.position || !Number.isFinite(width) || width <= 0 ||
      !Number.isFinite(dx) || !Number.isFinite(dy) || Math.hypot(dx, dy) < 4) return base;
  const columns = Math.round(dx / ((width + GRID_GAP) / GRID_COLUMNS));
  const rows = Math.round(dy / (GRID_ROW_HEIGHT + GRID_GAP));
  const x = widget.position.x + columns, y = widget.position.y + rows;
  return action === 'move' ? canvasActionAtCell(base, id, action, x, y)
    : canvasActionAtCell(base, id, action, x + widget.width - 1, y + widget.height - 1);
}
