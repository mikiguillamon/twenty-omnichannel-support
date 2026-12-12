import { t } from 'twenty-sdk/front-component';
import { useEffect, useRef } from 'react';
import { MIN_WIDGET_HEIGHT, MAX_WIDGET_HEIGHT, type DashboardWidget } from '../lib/dashboard-model.ts';
import { widgetSizePresets, type CanvasAction } from '../lib/dashboard-canvas.ts';

type SizePickerProps = {
  widget: DashboardWidget;
  onResize: (width: number, height: number) => void;
};

type Props = SizePickerProps & {
  mode: CanvasAction; first: boolean; last: boolean;
  onStep: (direction: -1 | 1) => void;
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

export function DashboardCanvasControls({ widget, mode, first, last, onStep, onResize, onInspect, onClose }: Props) {
  const move = mode === 'move';
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    // The toolbar precedes the grid in the tab order, even when opened from its last tile.
    panel.current?.focus?.({ preventScroll: true });
  }, [widget.id, mode]);
  return <section ref={panel} tabIndex={-1} className="omni-dashboard__layout" aria-label={(move ? t('Move') : t('Size of')) + ' ' + widget.title}
    onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); onClose(); } }}>
    <strong title={widget.title}>{widget.title}</strong>
    {move ? <div className="omni-dashboard__steps">
      <button type="button" disabled={first} onClick={() => onStep(-1)}>{t('Move up')}</button>
      <button type="button" disabled={last} onClick={() => onStep(1)}>{t('Move down')}</button>
    </div> : <>
      <WidgetSizePicker widget={widget} onResize={onResize}/>
      <div className="omni-dashboard__steps" role="group" aria-label={t('Height')}>
        <button type="button" aria-label={t('Decrease height')} title={t('Decrease height')}
          disabled={widget.height <= MIN_WIDGET_HEIGHT} onClick={() => onResize(widget.width, widget.height - 1)}>−</button>
        <span aria-live="polite">{widget.height} {t('rows')}</span>
        <button type="button" aria-label={t('Increase height')} title={t('Increase height')}
          disabled={widget.height >= MAX_WIDGET_HEIGHT} onClick={() => onResize(widget.width, widget.height + 1)}>+</button>
      </div>
    </>}
    <button type="button" onClick={onInspect}>{t('Fine adjustments')}</button>
    <button type="button" className="omni-dashboard__layout-done" onClick={onClose}>{t('Done')}</button>
  </section>;
}
