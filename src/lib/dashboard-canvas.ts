import { GRID_COLUMNS, MAX_LAYOUT_ROWS, layoutDashboard, moveDashboardWidgetTo, resizePositionedWidget, type Dashboard, type DashboardWidget } from './dashboard-model.ts';

export const GRID_ROW_HEIGHT = 48;
export const GRID_GAP = 12;
export type CanvasAction = 'move' | 'resize';

export function canvasOrder(widgets: readonly DashboardWidget[]): DashboardWidget[] {
  return [...widgets].sort((a,b)=>a.position!.y-b.position!.y||a.position!.x-b.position!.x);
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
