import { t } from 'twenty-sdk/front-component';
import { MIN_WIDGET_HEIGHT, MAX_WIDGET_HEIGHT, type DashboardWidget } from '../lib/dashboard-model.ts';
import type { CanvasAction } from '../lib/dashboard-canvas.ts';

type Props = {
  widget: DashboardWidget; mode: CanvasAction; first: boolean; last: boolean;
  surface: string; border: string; accent: string;
  onStep: (direction: -1 | 1) => void; onResize: (width: number, height: number) => void;
  onInspect: () => void; onClose: () => void;
};
const presets = [['Compact',3],['Medium',6],['Wide',8],['Full',12]] as const;

export function DashboardCanvasControls({widget, mode, first, last, surface, border, accent, onStep, onResize, onInspect, onClose}:Props) {
  const move=mode==='move';
  const button={background:surface,color:'inherit',border:'1px solid '+border,borderRadius:6,padding:'5px 9px',cursor:'pointer',minHeight:32,fontSize:12};
  return <section className="omni-dashboard__layout" aria-label={(move?(t('Move') + ' '):(t('Size of') + ' '))+widget.title}
    onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();onClose();}}}>
    <strong style={{marginRight:4}}>{widget.title}</strong>
    <div style={{display:'flex',alignItems:'center',flexWrap:'wrap',gap:5}}>
      {move?<><button type="button" style={button} disabled={first} onClick={()=>onStep(-1)}>{t('Move up')}</button>
        <button type="button" style={button} disabled={last} onClick={()=>onStep(1)}>{t('Move down')}</button></>
        :<>{presets.map(([name,width])=><button type="button" key={name} aria-pressed={widget.width===width}
          style={{...button,borderColor:widget.width===width?accent:border}} onClick={()=>onResize(width,widget.height)}>{t(name)}</button>)}
          <button type="button" style={button} disabled={widget.height<=MIN_WIDGET_HEIGHT} onClick={()=>onResize(widget.width,widget.height-1)}>{t('Decrease height')}</button>
          <button type="button" style={button} disabled={widget.height>=MAX_WIDGET_HEIGHT} onClick={()=>onResize(widget.width,widget.height+1)}>{t('Increase height')}</button></>}
      <button type="button" style={button} onClick={onInspect}>{t('Fine adjustments')}</button>
      <button type="button" style={button} onClick={onClose}>{t('Done')}</button>
    </div>
  </section>;
}
