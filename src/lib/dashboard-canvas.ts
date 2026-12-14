import {
  GRID_COLUMNS, MAX_LAYOUT_ROWS, isDataWidget, layoutWidgetRows,
  overlaps, sizeWidgetDraft,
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

/** The editor always starts with a positioned draft. Never feed an overlapping
 * proposal to the import/repair algorithm, which can move unrelated widgets. */
const rectangle = (item: DashboardWidget) => ({ ...item.position!, width: item.width, height: item.height });

export function canvasConflict(base: Dashboard, box: DashboardWidget) {
  if (!box.position) return;
  const rect = rectangle(box);
  return base.widgets.find(other => other.id !== box.id && other.position &&
    overlaps(rect, rectangle(other)));
}

// Only a vertical resize may move neighbours. Follow the old reading order
// and keep a floor per column so a spanning card never crosses either stack.
export function fitCanvasHeight(base: Dashboard, box: DashboardWidget): Dashboard | undefined {
  const item = base.widgets.find(w => w.id === box.id);
  if (!item?.position || !box.position || box.width !== item.width || box.height === item.height ||
      item.position.x !== box.position.x || item.position.y !== box.position.y) return;
  const floors = Array<number>(GRID_COLUMNS).fill(0);
  const oldFloors = floors.slice();
  const changes = new Map([[box.id, box]]);
  for (const w of canvasOrder(base.widgets)) {
    const { x, y } = w.position!;
    const end = x + w.width;
    const floor = Math.max(...floors.slice(x, end));
    // Preserve deliberate gaps on shrink. On growth a gap absorbs the change.
    const touching = Math.max(...oldFloors.slice(x, end)) === y;
    const nextY = touching ? floor : Math.max(floor, y);
    const bottom = nextY + (w === item ? box.height : w.height);
    if (bottom > MAX_LAYOUT_ROWS) return;
    if (nextY !== y) changes.set(w.id, { ...w, position: { x, y: nextY } });
    floors.fill(bottom, x, end);
    oldFloors.fill(y + w.height, x, end);
  }
  return { ...base, widgets: base.widgets.map(w => changes.get(w.id) ?? w) };
}

export function replaceCanvasWidget(base: Dashboard, box: DashboardWidget): Dashboard {
  const resized = fitCanvasHeight(base, box);
  if (resized) return resized;
  if (!box.position || canvasConflict(base, box)) return base;
  return { ...base, widgets: base.widgets.map(item => item.id === box.id ? box : item) };
}

// Find a nearby free slot, preferring the current column on ties. The user
// explicitly accepts the proposed location before anything is moved.
export function nearestCanvasSlot(base: Dashboard, box: DashboardWidget) {
  if (!box.position) return;
  const { x, y } = box.position;
  const maxY = MAX_LAYOUT_ROWS - box.height;
  for (let distance = 0; distance <= maxY + GRID_COLUMNS; distance++) {
    for (let dx = 0; dx <= Math.min(distance, GRID_COLUMNS - box.width); dx++) {
      const dy = distance - dx;
      for (const row of dy ? [y + dy, y - dy] : [y]) {
        if (row < 0 || row > maxY) continue;
        for (const col of dx ? [x + dx, x - dx] : [x]) {
          if (col < 0 || col + box.width > GRID_COLUMNS) continue;
          const candidate = { ...box, position: { x: col, y: row } };
          if (!canvasConflict(base, candidate)) return candidate;
        }
      }
    }
  }
}

export function resizeCanvasWidget(base: Dashboard, id: string, width: number, height: number) {
  const widget = base.widgets.find(item => item.id === id);
  if (!widget) return base;
  const sized = sizeWidgetDraft(widget, width, height);
  return sized === widget ? base : replaceCanvasWidget(base, sized);
}

const inSlot = (item: DashboardWidget, slot: DashboardWidget) =>
  item === slot ? item : { ...item, position: slot.position, width: slot.width, height: slot.height };

/** Exchange two complete slots. Each footprint stays occupied, even in a
 * tightly packed grid with mixed sizes. The preview shows the destination size. */
export function swapCanvasSlots(base: Dashboard, id: string, otherId: string): Dashboard {
  const a = base.widgets.find(item => item.id === id);
  const b = base.widgets.find(item => item.id === otherId);
  if (!a?.position || !b?.position || a === b) return base;
  return { ...base, widgets: base.widgets.map(item =>
    item === a ? inSlot(a, b) : item === b ? inSlot(b, a) : item) };
}

// Insert at the chosen reading position in one undoable change. Rotate the
// intervening slots exactly as repeated steps would, without reflowing rows.
export function insertCanvasWidget(base: Dashboard, id: string, index: number): Dashboard {
  const slots = canvasOrder(base.widgets);
  const from = slots.findIndex(w => w.id === id);
  if (from < 0 || !Number.isInteger(index) || !slots[index] || index === from) return base;
  const ordered = slots.slice();
  ordered.splice(index, 0, ...ordered.splice(from, 1));
  const placed = new Map(ordered.map((item, i) => [item.id, inSlot(item, slots[i])]));
  return { ...base, widgets: base.widgets.map(item => placed.get(item.id)!) };
}

export function stepCanvasWidget(base: Dashboard, id: string, direction: -1 | 1): Dashboard {
  const sorted = canvasOrder(base.widgets);
  const index = sorted.findIndex(w => w.id === id);
  const target = sorted[index + direction];
  return index < 0 || !target ? base : swapCanvasSlots(base, id, target.id);
}

/** Global reflow is available only as an explicit preview in the overview. */
export function arrangeCanvasRows(base: Dashboard): Dashboard {
  const rows = layoutWidgetRows(canvasOrder(base.widgets), group);
  const byId = new Map(rows.map(item => [item.id, item]));
  const widgets = base.widgets.map(item => byId.get(item.id)!);
  return widgets.every((item, i) => item === base.widgets[i]) ? base : { ...base, widgets };
}

export type CanvasProposal = {
  box: DashboardWidget;
  layout: Dashboard;
  blockedBy?: DashboardWidget;
  swapWith?: DashboardWidget;
};

export function proposeCanvasSwap(base: Dashboard, id: string, targetId: string): CanvasProposal | undefined {
  const layout = swapCanvasSlots(base, id, targetId);
  if (layout === base) return;
  return { layout, box: layout.widgets.find(w => w.id === id)!, swapWith: base.widgets.find(w => w.id === targetId) };
}

export function proposeCanvasCell(base: Dashboard, id: string, action: CanvasAction,
  column: number, row: number): CanvasProposal | undefined {
  const item = base.widgets.find(w => w.id === id);
  if (!item?.position || !Number.isFinite(column) || !Number.isFinite(row)) return;
  const { x, y } = item.position;
  const position = {
    x: Math.max(0, Math.min(Math.round(column), GRID_COLUMNS - item.width)),
    y: Math.max(0, Math.min(Math.round(row), MAX_LAYOUT_ROWS - item.height)),
  };
  const box = action === 'move' ? { ...item, position } : sizeWidgetDraft(item,
    Math.min(column, GRID_COLUMNS - 1) - x + 1, Math.min(row, MAX_LAYOUT_ROWS - 1) - y + 1);
  if (box.position!.x === x && box.position!.y === y && box.width === item.width && box.height === item.height) return;
  const layout = replaceCanvasWidget(base, box);
  if (layout !== base) return { box, layout };
  const conflict = canvasConflict(base, box);
  if (!conflict) return;
  if (action === 'move' && conflict.width === item.width && conflict.height === item.height &&
      conflict.position!.x === position.x && conflict.position!.y === position.y) {
    return proposeCanvasSwap(base, id, conflict.id);
  }
  return { box, layout: base, blockedBy: conflict };
}

export function canvasActionAtCell(base: Dashboard, id: string, action: CanvasAction, column: number, row: number): Dashboard {
  return proposeCanvasCell(base, id, action, column, row)?.layout ?? base;
}

export function proposeCanvasDrag(base: Dashboard, id: string, action: CanvasAction,
  dx: number, dy: number, width: number, pointer?: { x: number; y: number; bottom: number }): CanvasProposal | undefined {
  const widget = base.widgets.find(item => item.id === id);
  if (!widget?.position || !Number.isFinite(width) || width <= 0 ||
      !Number.isFinite(dx) || !Number.isFinite(dy) || Math.hypot(dx, dy) < 4) return;
  const pitchX = (width + GRID_GAP) / GRID_COLUMNS;
  const pitchY = GRID_ROW_HEIGHT + GRID_GAP;
  const column = widget.position.x + dx / pitchX;
  const row = widget.position.y + dy / pitchY;
  if (action === 'resize') {
    return proposeCanvasCell(base, id, action, Math.round(column) + widget.width - 1, Math.round(row) + widget.height - 1);
  }
  // With a real pointer, hit-test its location regardless of where the user
  // grabbed the title. Keep the grab offset when moving into an empty space.
  if (pointer) {
    if (pointer.x < 0 || pointer.x >= width || pointer.y < 0) return;
    const target = base.widgets.find(other => {
      if (other === widget || !other.position) return false;
      const x = pointer.x - other.position.x * pitchX, y = pointer.y - other.position.y * pitchY;
      return x >= 0 && x < other.width * pitchX - GRID_GAP && y >= 0 && y < other.height * pitchY - GRID_GAP;
    });
    if (target) return proposeCanvasSwap(base, id, target.id);
    return proposeCanvasCell(base, id, action, column, Math.min(row, pointer.bottom));
  }
  // Delta-only callers have no hit target. Require deliberate travel and a
  // matching footprint before snapping a partial overlap to a slot.
  const travelled = Math.abs(dx / pitchX) >= widget.width / 2 || Math.abs(dy / pitchY) >= widget.height / 2;
  const target = travelled && base.widgets.find(other => other !== widget && other.position &&
    other.width === widget.width && other.height === widget.height &&
    column >= other.position.x && column < other.position.x + other.width - 0.5 &&
    row >= other.position.y && row < other.position.y + other.height - 0.5);
  if (target) return proposeCanvasSwap(base, id, target.id);
  if (Math.round(column) < 0 || column >= GRID_COLUMNS || Math.round(row) < 0 || row >= MAX_LAYOUT_ROWS) return;
  return proposeCanvasCell(base, id, action, column, row);
}

export function previewCanvasDrag(...args: Parameters<typeof proposeCanvasDrag>): Dashboard {
  return proposeCanvasDrag(...args)?.layout ?? args[0];
}

// Show a few useful drop targets without rendering a button for every grid cell.
// The first open row below the last tile is always reachable, even on mobile.
export function openCanvasSlots(base: Dashboard, item: DashboardWidget, firstOnly = false) {
  const anchors = new Set([0, ...base.widgets.map(w => w.position!.y + w.height)]);
  const slots: DashboardWidget[] = [];
  const occupied = base.widgets.map(rectangle);
  for (const y of [...anchors].sort((a, b) => a - b)) {
    if (y + item.height > MAX_LAYOUT_ROWS) continue;
    for (let x = 0; x + item.width <= GRID_COLUMNS; x++) {
      const candidate = { ...item, position: { x, y } };
      const rect = rectangle(candidate);
      if (!occupied.some(other => overlaps(rect, other))) {
        slots.push(candidate);
        if (firstOnly) return slots;
        occupied.push(rect);
        x += item.width - 1;
      }
    }
  }
  return slots;
}

// A horizontal cut must never split a tall widget. Keep staggered neighbours
// together and preserve the gap between the two bands, even for unequal heights.
export function moveCanvasRow(base: Dashboard, id: string, direction: -1 | 1): Dashboard {
  const bands: { top: number; bottom: number; members: DashboardWidget[] }[] = [];
  for (const widget of canvasOrder(base.widgets)) {
    const top = widget.position!.y;
    const bottom = top + widget.height;
    const last = bands.at(-1);
    if (!last || top >= last.bottom) bands.push({ top, bottom, members: [widget] });
    else {
      last.bottom = Math.max(last.bottom, bottom);
      last.members.push(widget);
    }
  }
  const index = bands.findIndex(b => b.members.some(w => w.id === id));
  if (index < 0 || !bands[index + direction]) return base;
  const first = Math.min(index, index + direction);
  const a = bands[first], b = bands[first + 1];
  return { ...base, widgets: base.widgets.map(widget => {
    const offset = a.members.includes(widget) ? b.bottom - a.bottom
      : b.members.includes(widget) ? a.top - b.top : 0;
    const { x, y } = widget.position!;
    return offset ? { ...widget, position: { x, y: y + offset } } : widget;
  }) };
}
