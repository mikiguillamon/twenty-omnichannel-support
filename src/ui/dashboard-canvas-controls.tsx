import { MIN_WIDGET_HEIGHT, MAX_WIDGET_HEIGHT, type DashboardWidget } from '../lib/dashboard-model.ts';
import type { CanvasAction } from '../lib/dashboard-canvas.ts';

type Props = {
  widget: DashboardWidget; mode: CanvasAction; first: boolean; last: boolean;
  surface: string; border: string; accent: string;
  onStep: (direction: -1 | 1) => void; onResize: (width: number, height: number) => void;
  onInspect: () => void; onClose: () => void;
};
const presets = [['Compacto',3],['Medio',6],['Ancho',8],['Completo',12]] as const;

export function DashboardCanvasControls({widget, mode, first, last, surface, border, accent, onStep, onResize, onInspect, onClose}:Props) {
  const move=mode==='move';
  const button={background:surface,color:'inherit',border:'1px solid '+border,borderRadius:6,padding:'5px 9px',cursor:'pointer',minHeight:32,fontSize:12};
  return <section className="omni-dashboard__canvas-controls" aria-label={(move?'Mover ':'Tamaño de ')+widget.title}
    style={{gridColumn:'1 / -1',gridRow:'var(--omni-control-row, '+(widget.position!.y+1)+' / span 3)',alignSelf:'start',zIndex:4,
      background:surface,border:'1px solid '+accent,borderRadius:8,padding:10,boxSizing:'border-box',boxShadow:'0 3px 12px #0001'}}
    onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();onClose();}}}>
    <div style={{display:'flex',alignItems:'center',flexWrap:'wrap',gap:6}}>
      <strong style={{fontSize:13,marginRight:'auto'}}>{move?'Mover':'Tamaño'} · {widget.title}</strong>
      <button type="button" style={button} onClick={onClose}>Listo</button>
    </div>
    {!move&&<span className="omni-dashboard__mobile-sizing" style={{fontSize:12}}>Anchura en escritorio</span>}
    <div style={{marginTop:8,display:'flex',alignItems:'center',flexWrap:'wrap',gap:5}}>
      {move?<><button type="button" style={button} disabled={first} onClick={()=>onStep(-1)}>↑ Antes</button>
        <button type="button" style={button} disabled={last} onClick={()=>onStep(1)}>↓ Después</button></>
        :<>{presets.map(([name,width])=><button type="button" key={name} aria-pressed={widget.width===width}
          style={{...button,borderColor:widget.width===width?accent:border}} onClick={()=>onResize(width,widget.height)}>{name}</button>)}
          <button type="button" style={button} disabled={widget.height<=MIN_WIDGET_HEIGHT} onClick={()=>onResize(widget.width,widget.height-1)}>Menos alto</button>
          <button type="button" style={button} disabled={widget.height>=MAX_WIDGET_HEIGHT} onClick={()=>onResize(widget.width,widget.height+1)}>Más alto</button></>}
      <button type="button" style={button} onClick={onInspect}>Ajuste preciso</button>
    </div>
  </section>;
}
