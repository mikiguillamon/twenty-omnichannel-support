import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { area, curveLinear, curveMonotoneX, line } from 'd3-shape';
import type { Point } from '../lib/dashboard-analytics.ts';
import { chartScale, chartSegments } from '../lib/dashboard-chart-scale.ts';
import type { ChartPresentation } from '../lib/dashboard-advanced-config.ts';
import { axisLabel, chartColor, chartTicks } from './dashboard-chart-primitives.tsx';

type Props = {
  points: Point[];
  previousPoints?: Point[];
  kind: 'line' | 'area';
  dark: boolean;
  title: string;
  accent?: string;
  format: (value: number | null) => string;
  presentation: ChartPresentation;
  wholeValues: boolean;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;
const shortDate = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const longDate = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortMonth = new Intl.DateTimeFormat('es-ES', { month: 'short', year: '2-digit', timeZone: 'UTC' });
const longMonth = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function label(name: string, full = false) {
  if (DAY.test(name)) {
    const date = new Date(name + 'T00:00:00Z');
    if (Number.isFinite(date.getTime())) return (full ? longDate : shortDate).format(date);
  }
  if (MONTH.test(name)) {
    const date = new Date(name + '-01T00:00:00Z');
    if (Number.isFinite(date.getTime())) return (full ? longMonth : shortMonth).format(date);
  }
  return name;
}

function positions(points: Point[]) {
  if (points.length === 1) return [50];
  // Long historical periods may omit empty buckets. Preserve elapsed time on the axis.
  const monthly = points.every(point => MONTH.test(point.name));
  const times = monthly
    ? points.map(point => Number(point.name.slice(0, 4)) * 12 + Number(point.name.slice(5)))
    : points.map(point => DAY.test(point.name) ? Date.parse(point.name + 'T00:00:00Z') : NaN);
  const ordered = times.every((value, index) => Number.isFinite(value) && (index === 0 || value > times[index - 1]));
  const last = times.length - 1;
  return times.map((value, index) => 2 + 96 * (ordered ? (value - times[0]) / (times[last] - times[0]) : index / last));
}

export function DashboardTimeline({points,previousPoints,kind,dark,title,accent,format,presentation,wholeValues}: Props) {
  const hintId = useId();
  const fillId = 'omni-fill-' + hintId.replace(/[^\w-]/g, '');
  const [hovered, setHovered] = useState<number>();
  const [pinned, setPinned] = useState<number>();
  const [keyboard, setKeyboard] = useState<number>();
  const geometry = useMemo(() => {
    const segments = chartSegments(points);
    const previousSegments=previousPoints?chartSegments(previousPoints):[];
    const scale = chartScale([...points,...(previousPoints??[])].map(point => point.value), presentation);
    const x = positions(points);
    const y = (value: number) => 6 + (100-scale.position(value))*0.88;
    type Vertex = {index:number;value:number};
    const trace = line<Vertex>().x(point => x[point.index]*3).y(point => y(point.value)).curve(kind==='area'?curveMonotoneX:curveLinear);
    const fill = area<Vertex>().x(point => x[point.index]*3).y0(y(0)).y1(point => y(point.value)).curve(curveMonotoneX);
    return {
      x, y,
      ticks: chartTicks(scale, 4, wholeValues),
      paths: segments.filter(run => run.length > 1).map(run => ({line: trace(run), area: kind==='area'?fill(run):null})),
      previousPaths:previousSegments.filter(run=>run.length>1).map(run=>trace(run)),
      previousDots:previousSegments.filter(run=>run.length===1).map(run=>run[0]),
      dots: segments.filter(run => run.length === 1).map(run => run[0]),
      hasData: segments.length > 0 || previousSegments.length > 0,
    };
  },[points,previousPoints,presentation,wholeValues,kind]);
  if (!geometry.hasData) return <p role="status" className="omni-chart-empty">Sin valores para este período</p>;

  const last = points.length - 1;
  const active = hovered ?? pinned ?? keyboard;
  const index = active === undefined ? undefined : Math.min(active,last);
  const current = index === undefined ? undefined : points[index];
  const reference=index===undefined?undefined:previousPoints?.[index];
  const referenceValue=reference?.value==null?'Sin valor':format(reference.value);
  const value = current?.value == null ? 'Sin valor' : format(current.value);
  const currentX = index === undefined ? 50 : geometry.x[index];
  const currentY = current?.value == null ? 50 : geometry.y(current.value);
  const stroke = accent || chartColor(0, dark, presentation.palette);
  const referenceColor=dark?'#A1B1C9':'#72839A';
  const dates = [...new Set([0, ...[0.25, 0.5, 0.75].map(fraction => Math.round(last*fraction)), last])];
  const tooltipX = currentX < 49
    ? 'calc(' + currentX + '% + 12px)'
    : 'calc(' + currentX + '% - var(--omni-tooltip-width) - 12px)';

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && active !== undefined) {
      event.stopPropagation();
      setHovered(undefined);
      setPinned(undefined);
      setKeyboard(undefined);
      return;
    }
    const currentIndex = index ?? last;
    const next = event.key === 'ArrowLeft' ? Math.max(0, currentIndex - 1)
      : event.key === 'ArrowRight' ? Math.min(last, currentIndex + 1)
      : event.key === 'Home' ? 0
      : event.key === 'End' ? last
      : undefined;
    if (next === undefined) return;
    event.preventDefault();
    setPinned(undefined);
    setHovered(undefined);
    setKeyboard(next);
  }

  return <div className="omni-chart-timeline">
    {presentation.target!==null&&<span className="omni-chart-target">Objetivo {format(presentation.target)}</span>}
    <div className="omni-chart-timeline__grid">
      <div className="omni-chart-timeline__axis" aria-hidden="true">
        {geometry.ticks.map(tick=><span key={tick} style={{top:geometry.y(tick)+'%'}}>{axisLabel(tick)}</span>)}
      </div>
      <div className="omni-chart-timeline__plot" role="application" aria-label={title+' · gráfico temporal'}
        aria-describedby={hintId} tabIndex={0} onKeyDown={navigate} onBlur={()=>setKeyboard(undefined)}
        onFocus={()=>setKeyboard(previous=>previous??last)} onPointerLeave={()=>setHovered(undefined)}>
        <svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">
          {kind==='area'&&<defs><linearGradient id={fillId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={stroke} stopOpacity=".23"/><stop offset="100%" stopColor={stroke} stopOpacity=".04"/>
          </linearGradient></defs>}
          {presentation.grid&&geometry.ticks.map(tick=><line key={tick} x1={0} x2={300} y1={geometry.y(tick)} y2={geometry.y(tick)}
            stroke={dark?'#3A4252':'#E6EAF0'} style={{vectorEffect:'non-scaling-stroke'}}/>)}
          {presentation.target!==null&&<line x1={0} x2={300} y1={geometry.y(presentation.target)} y2={geometry.y(presentation.target)}
            stroke="currentColor" opacity=".58" strokeDasharray="4 4" style={{vectorEffect:'non-scaling-stroke'}}/>}
          {geometry.previousPaths.map((path,i)=><path key={'previous-'+i} d={path??''} fill="none"
            stroke={referenceColor} strokeWidth="1.5" strokeDasharray="4 4" style={{vectorEffect:'non-scaling-stroke'}}/>)}
          {geometry.paths.map((path,i)=><g key={i}>
            {kind==='area'&&<path d={path.area??''} fill={'url(#'+fillId+')'}/>}
            <path d={path.line??''} fill="none" stroke={stroke} strokeWidth="2.25"
              strokeLinejoin="round" strokeLinecap="round" style={{vectorEffect:'non-scaling-stroke'}}/>
          </g>)}
          {current&&<line x1={currentX*3} x2={currentX*3} y1={0} y2={100} stroke={stroke}
            opacity=".46" strokeDasharray="3 4" style={{vectorEffect:'non-scaling-stroke'}}/>}
        </svg>
        {geometry.dots.map(point=><span key={point.index} aria-hidden="true" className="omni-chart-point"
          style={{left:geometry.x[point.index]+'%', top:geometry.y(point.value)+'%', background:stroke}}/>)}
        {geometry.previousDots.map(point=><span key={'previous-'+point.index} aria-hidden="true" className="omni-chart-point"
          style={{left:geometry.x[point.index]+'%', top:geometry.y(point.value)+'%', background:referenceColor}}/>)}
        {reference&&reference.value!==null&&<span aria-hidden="true" className="omni-chart-point"
          style={{left:currentX+'%', top:geometry.y(reference.value)+'%', background:referenceColor}}/>}
        {current&&current.value!==null&&<span aria-hidden="true" className="omni-chart-point omni-chart-point--active"
          style={{left:currentX+'%', top:currentY+'%', borderColor:stroke}}/>}
        <div className="omni-chart-timeline__targets" aria-hidden="true">
          {points.map((point,i)=>{
            const left = i === 0 ? 0 : (geometry.x[i-1]+geometry.x[i])/2;
            const right = i === last ? 100 : (geometry.x[i]+geometry.x[i+1])/2;
            return <span key={i} style={{left:left+'%',width:(right-left)+'%'}}
              onPointerEnter={event=>{if(event.pointerType!=='touch')setHovered(i);}}
              onClick={()=>{setKeyboard(undefined);setPinned(previous=>previous===i?undefined:i);}}
              data-period={point.name}/>;
          })}
        </div>
        <div className="omni-chart-tooltip" data-comparison={reference?'true':'false'} hidden={!current} aria-hidden="true"
          style={{left:'clamp(4px, '+tooltipX+', max(4px, calc(100% - var(--omni-tooltip-width) - 4px)))',
            top:'clamp(4px, '+currentY+'%, max(4px, calc(100% - '+(reference?112:78)+'px)))'}}>
          {current&&<>
            <span className="omni-chart-tooltip__date">{label(current.name,true)}</span>
            <div className="omni-chart-tooltip__value"><span aria-hidden="true" className="omni-chart-swatch" style={{background:stroke}}/><strong>{value}</strong></div>
            {reference&&<div className="omni-chart-tooltip__reference">
              <span className="omni-chart-swatch" style={{background:referenceColor}}/><span>{label(reference.name)}</span><strong>{referenceValue}</strong>
            </div>}
          </>}
        </div>
        <span id={hintId} className="omni-chart-sr">Usa las flechas izquierda y derecha para consultar los valores. Escape cierra el detalle.</span>
        <span className="omni-chart-sr" role="status" aria-live="polite">
          {keyboard!==undefined&&current?label(current.name,true)+' · '+value+(reference?' · Anterior: '+label(reference.name,true)+' · '+referenceValue:''):''}
        </span>
      </div>
      <div className="omni-chart-timeline__dates" aria-hidden="true">
        {dates.map((i,n)=>{
          const edge=n===0?'start':n===dates.length-1?'end':'inside';
          const minor=edge==='inside'&&i!==Math.round(last*0.5);
          return <span key={i} data-edge={points.length===1?'inside':edge} data-minor={minor?'true':'false'}
            style={{left:geometry.x[i]+'%'}} title={label(points[i].name,true)}>{label(points[i].name)}</span>;
        })}
      </div>
    </div>
    {previousPoints&&<div className="omni-chart-period-legend" aria-label="Períodos comparados">
      <span><i aria-hidden="true" style={{borderColor:stroke}}/>Actual</span>
      <span><i aria-hidden="true" style={{borderColor:referenceColor,borderTopStyle:'dashed'}}/>Anterior</span>
    </div>}
  </div>;
}
