import { t } from 'twenty-sdk/front-component';
import { useEffect, useRef, useState } from 'react';
import { GRID_COLUMNS, MIN_WIDGET_WIDTH, MIN_WIDGET_HEIGHT, MAX_WIDGET_HEIGHT, sizeWidgetDraft, type Dashboard, type DashboardWidget } from '../lib/dashboard-model.ts';
import { canvasOrder, canvasConflict, fitCanvasHeight, nearestCanvasSlot, widgetSizePresets, type CanvasAction } from '../lib/dashboard-canvas.ts';

import { slotLabel } from './dashboard-overview.tsx';

export function LayoutConflict({ draft, box, onAccept }: {
  draft: Dashboard; box: DashboardWidget; onAccept: (box: DashboardWidget) => void;
}) {
  const obstacle = canvasConflict(draft, box);
  if (!obstacle) return null;
  const suggestion = nearestCanvasSlot(draft, box);
  return <div className="omni-dashboard__conflict" role="status">
    <span>{box.width} × {box.height} · {t('Occupied by “{title}”.', { title: obstacle.title })}</span>
    {suggestion ? <button type="button" onClick={() => onAccept(suggestion)}>
      {t('Use free space')} · {slotLabel(suggestion)}
    </button> : t('Choose a smaller size.')}
  </div>;
}

type SizePickerProps = {
  widget: DashboardWidget;
  onResize: (width: number, height: number) => void;
};

type Props = SizePickerProps & {
  draft: Dashboard; onArrange: () => void; onPlace: (box: DashboardWidget) => void;
  mode: CanvasAction; first: boolean; last: boolean;
  onStep: (direction: -1 | 1) => void; onInsert: (index: number) => void;
  onInspect: () => void; onClose: () => void;
};

export function WidgetSizePicker({ widget, onResize }: SizePickerProps) {
  const names = [t('Compact'), t('Medium'), t('Wide'), t('Full')];
  return <div className="omni-dashboard__sizes" role="group" aria-label={t('Widget size')}>
    {widgetSizePresets(widget.kind).map(({ width, height }, index) => {
      const selected = widget.width === width && widget.height === height;
      const dimensions = t('{width} columns × {height} rows', { width, height });
      return <button key={index} type="button" aria-pressed={selected} title={dimensions}
        aria-label={names[index] + ', ' + dimensions} onClick={() => onResize(width, height)}>
        <span>{names[index]}</span>
        <span className="omni-dashboard__dimensions">{width} × {height}</span>
      </button>;
    })}
  </div>;
}

export function DashboardCanvasControls({ draft, widget, mode, first, last, onStep, onInsert, onResize, onInspect, onClose, onArrange, onPlace }: Props) {
  const [blocked, setBlocked] = useState<DashboardWidget>();
  function resize(width: number, height: number) {
    const next = sizeWidgetDraft(widget, width, height);
    if (canvasConflict(draft, next) && !fitCanvasHeight(draft, next)) { setBlocked(next); return; }
    setBlocked(undefined);
    onResize(width, height);
  }
  const move = mode === 'move';
  const slots = move ? canvasOrder(draft.widgets) : [];
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    // The toolbar precedes the grid in the tab order, even when opened from its last tile.
    setBlocked(undefined);
    panel.current?.focus?.({ preventScroll: true });
  }, [widget.id, mode]);
  return <section ref={panel} tabIndex={-1} className="omni-dashboard__layout" aria-label={(move ? t('Move') : t('Size of')) + ' ' + widget.title}
    onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); onClose(); } }}>
    <strong title={widget.title}>{widget.title}
      {widget.position && <span className="omni-dashboard__dimensions">{slotLabel(widget)}</span>}
    </strong>
    {move ? <>
      <label className="omni-dashboard__order">{t('Position')}
        <select value={slots.findIndex(w => w.id === widget.id)} onChange={event => onInsert(Number(event.target.value))}>
          {slots.map((w, index) => <option key={index} value={index}>{index + 1} · {w.title} ({w.width} × {w.height})</option>)}
        </select>
      </label>
      <div className="omni-dashboard__steps">
      <button type="button" disabled={first} onClick={() => onStep(-1)}>{t('Move up')}</button>
      <button type="button" disabled={last} onClick={() => onStep(1)}>{t('Move down')}</button>
    </div>
      <button type="button" onClick={onArrange}>{t('Arrange widgets')}</button>
    </> : <>
      <WidgetSizePicker widget={widget} onResize={resize}/>
      <div className="omni-dashboard__steps" role="group" aria-label={t('Width')}>
        <button type="button" aria-label={t('Decrease width')} title={t('Decrease width')}
          disabled={widget.width <= MIN_WIDGET_WIDTH} onClick={() => resize(widget.width - 1, widget.height)}>−</button>
        <span aria-live="polite">{widget.width} {t('columns')}</span>
        <button type="button" aria-label={t('Increase width')} title={t('Increase width')}
          disabled={widget.width >= GRID_COLUMNS} onClick={() => resize(widget.width + 1, widget.height)}>+</button>
      </div>
      <div className="omni-dashboard__steps" role="group" aria-label={t('Height')}>
        <button type="button" aria-label={t('Decrease height')} title={t('Decrease height')}
          disabled={widget.height <= MIN_WIDGET_HEIGHT} onClick={() => resize(widget.width, widget.height - 1)}>−</button>
        <span aria-live="polite">{widget.height} {t('rows')}</span>
        <button type="button" aria-label={t('Increase height')} title={t('Increase height')}
          disabled={widget.height >= MAX_WIDGET_HEIGHT} onClick={() => resize(widget.width, widget.height + 1)}>+</button>
      </div>
    </>}
    <button type="button" onClick={onInspect}>{t('Fine adjustments')}</button>
    <button type="button" className="omni-dashboard__layout-done" onClick={onClose}>{t('Done')}</button>
    {move && <span className="omni-dashboard__step-note">{t('Choose a position to insert the widget, or tap another handle to swap. Each slot keeps its size.')}</span>}
    {!move && blocked?.id === widget.id && <LayoutConflict draft={draft} box={blocked}
      onAccept={box => { setBlocked(undefined); onPlace(box); }}/>}
  </section>;
}
