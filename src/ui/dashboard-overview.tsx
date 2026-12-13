import { useEffect, useRef, useState } from 'react';
import { t } from 'twenty-sdk/front-component';
import type { Dashboard, DashboardWidget } from '../lib/dashboard-model.ts';
import { arrangeCanvasRows, canvasOrder, moveCanvasRow, openCanvasSlots, replaceCanvasWidget, swapCanvasSlots } from '../lib/dashboard-canvas.ts';
import { WidgetSample } from './dashboard-widget-gallery.tsx';
import { DashboardIcon } from './dashboard-icon.tsx';

export function gridArea(box: DashboardWidget) {
  return {
    gridColumn: (box.position!.x + 1) + ' / span ' + box.width,
    gridRow: (box.position!.y + 1) + ' / span ' + box.height,
  };
}

export function slotLabel(box: DashboardWidget) {
  return t('Column {column}, row {row}', { column: box.position!.x + 1, row: box.position!.y + 1 });
}

type Props = {
  draft: Dashboard;
  initialId?: string;
  showingRows: boolean;
  onPreview: (draft?: Dashboard) => void;
  onApply: (next: Dashboard) => void;
  onClose: () => void;
};

export function DashboardOverview({ draft, initialId, showingRows, onPreview, onApply, onClose }: Props) {
  const [picked, setPicked] = useState(initialId);
  const [notice, setNotice] = useState<{ layout: Dashboard; text: string }>();
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { panel.current?.focus?.({preventScroll: !initialId}); }, []);
  const arranged = arrangeCanvasRows(draft);
  const widgets = canvasOrder(showingRows ? arranged.widgets : draft.widgets);
  const current = showingRows ? undefined : widgets.find(w => w.id === picked);
  const up = current ? moveCanvasRow(draft, current.id, -1) : draft;
  const down = current ? moveCanvasRow(draft, current.id, 1) : draft;
  const slots = current ? openCanvasSlots(draft, current) : [];
  function apply(next: Dashboard, message: string) {
    setPicked(undefined);
    if (showingRows) onPreview();
    setNotice({ layout: next, text: message });
    onApply(next);
    panel.current?.focus?.({ preventScroll: true });
  }
  function cancel() {
    setNotice(undefined);
    if (current) setPicked(undefined);
    else if (showingRows) onPreview();
    else onClose();
  }
  return <section ref={panel} tabIndex={-1} className="omni-dashboard__overview" aria-label={t('Arrange widgets')}
    onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); cancel(); } }}>
    <div className="omni-dashboard__layout">
      <div role="status">
        {showingRows ? t('Preview only. Widgets will fit into rows in reading order.')
          : current ? t('Swap slots and sizes with “{title}” or choose an empty space.', { title: current.title })
          : notice?.layout === draft ? notice.text : t('Select a widget to move it or swap it with another.')}
      </div>
      {current && <div className="omni-dashboard__steps">
        <button type="button" disabled={up === draft} onClick={() => apply(up, t('Row moved up.'))}>{t('Move row up')}</button>
        <button type="button" disabled={down === draft} onClick={() => apply(down, t('Row moved down.'))}>{t('Move row down')}</button>
      </div>}
      {current || showingRows ? <button type="button" onClick={cancel}>{t('Cancel')}</button>
        : <button type="button" disabled={arranged === draft} onClick={() => onPreview(draft)}>{t('Preview automatic rows')}</button>}
      {showingRows ? <button type="button" className="omni-dashboard__layout-done"
        onClick={() => apply(arranged, t('Widgets arranged in rows.'))}>{t('Apply rows')}</button>
        : <button type="button" className="omni-dashboard__layout-done" onClick={onClose}>{t('Done')}</button>}
    </div>
    <div className="omni-dashboard__map">
      {widgets.map((w, index) => {
        const label = w.title + ' · ' + w.width + ' × ' + w.height + ' · ' + slotLabel(w);
        return <button key={index} type="button" style={gridArea(w)} title={label} aria-label={label}
          aria-pressed={current === w} aria-disabled={showingRows}
          onClick={() => {
            if (showingRows) return;
            if (current && current !== w) {
              apply(swapCanvasSlots(draft, current.id, w.id), t('Swapped “{first}” and “{second}”.', { first: current.title, second: w.title }));
            } else {
              setNotice(undefined);
              setPicked(current ? undefined : w.id);
            }
          }}>
          {w.height >= 4 && <WidgetSample kind={w.kind} accent="var(--omni-accent)"/>}
          <strong>{w.title}</strong>
          <span>{w.width} × {w.height}</span>
        </button>;
      })}
      {slots.map(slot => <button key={slot.position!.x + '-' + slot.position!.y} type="button"
        className="omni-dashboard__vacancy" style={gridArea(slot)} title={slotLabel(slot)}
        aria-label={t('Move here') + ' · ' + slotLabel(slot)}
        onClick={() => apply(replaceCanvasWidget(draft, slot), slot.title + ' · ' + slotLabel(slot))}>
        <DashboardIcon name="add"/><span>{t('Move here')}</span>
      </button>)}
    </div>
  </section>;
}
