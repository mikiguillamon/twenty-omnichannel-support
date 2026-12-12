import { chartColor } from '../lib/dashboard-theme.ts';
import { t, useLocale } from 'twenty-sdk/front-component';
import { useMemo } from 'react';
import { area, curveLinear, curveMonotoneX, line } from 'd3-shape';
import type { Point } from '../lib/dashboard-analytics.ts';
import { chartScale, chartSegments } from '../lib/dashboard-chart-scale.ts';
import type { ChartPresentation, WidgetPagination, WidgetVisibility } from '../lib/dashboard-advanced-config.ts';
import { axisLabel, chartTicks } from './dashboard-chart-primitives.tsx';
import { ChartInspectionKeyboard, ChartInspectionTooltip, useChartInspection, type InspectionDetail } from './dashboard-chart-inspection.tsx';
import { WidgetPager, useWidgetPage } from './dashboard-widget-page.tsx';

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
  showLegend?: boolean;
  pagination?: WidgetPagination | null;
  visibility?: Partial<WidgetVisibility>;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;

function label(locale: string, name: string, full = false) {
  const month = full ? 'long' : 'short';
  if (DAY.test(name)) {
    const date = new Date(name + 'T00:00:00Z');
    if (Number.isFinite(date.getTime())) return new Intl.DateTimeFormat(locale, { day: 'numeric', month, ...(full ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(date);
  }
  if (MONTH.test(name)) {
    const date = new Date(name + '-01T00:00:00Z');
    if (Number.isFinite(date.getTime())) return new Intl.DateTimeFormat(locale, { month, year: full ? 'numeric' : '2-digit', timeZone: 'UTC' }).format(date);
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

// Choose labels by elapsed time, not by index. Several calendar buckets can
// occupy the same few pixels when a historical series has a long gap.
function dateLabels(x:number[]) {
  if(x.length<2)return x.map((_,i)=>({i,minor:false}));
  const last=x.length-1;
  function closest(target:number,threshold:number) {
    const index=x.reduce((best,value,i)=>Math.abs(target-value)<Math.abs(target-x[best])?i:best,0);
    return Math.abs(x[index]-target)<=threshold?index:undefined;
  }
  const middle=closest(50,16);
  const minor=(target:number)=>{
    const index=closest(target,5);
    return index!==undefined&&(middle===undefined||Math.abs(x[index]-x[middle])>=16)?index:undefined;
  };
  return [0,minor(26),middle,minor(74),last].flatMap(i=>i===undefined?[]:[{i,minor:i!==0&&i!==last&&i!==middle}]);
}

export function DashboardTimeline({points,previousPoints,kind,dark,title,accent,format,presentation,wholeValues,showLegend=true,pagination,visibility}: Props) {
  const locale=useLocale();
  const comparison=visibility?.comparison===false?undefined:previousPoints;
  const target=visibility?.target===false?null:presentation.target;
  const showAxis=visibility?.valueAxis!==false;
  const showTooltip=visibility?.tooltips!==false;
  const {page,pageCount,first,visibleRows,setPage}=useWidgetPage(points,null,pagination);
  const end=first+visibleRows.length;
  const inspection=useChartInspection<number>(showTooltip);
  const fillId = 'omni-fill-' + inspection.hintId.replace(/[^\w-]/g, '');
  const {scale,hasData}=useMemo(()=>{
    const values=[...points,...(comparison??[])].map(point=>point.value);
    return {scale:chartScale(values,{...presentation,target}),hasData:points.length>0&&values.some(Number.isFinite)};
  },[points,comparison,presentation,target]);
  const geometry = useMemo(() => {
    const pagePoints=points.slice(first,end);
    const segments = chartSegments(pagePoints);
    const previousSegments=comparison?chartSegments(comparison.slice(first,end)):[];
    const x = positions(pagePoints);
    const y = (value: number) => 6 + (100-scale.position(value))*0.88;
    type Vertex = {index:number;value:number};
    const trace = line<Vertex>().x(point => x[point.index]*3).y(point => y(point.value)).curve(kind==='area'?curveMonotoneX:curveLinear);
    const fill = area<Vertex>().x(point => x[point.index]*3).y0(y(0)).y1(point => y(point.value)).curve(curveMonotoneX);
    return {
      x, y, dates:dateLabels(x),
      ticks: chartTicks(scale, 4, wholeValues),
      paths: segments.filter(run => run.length > 1).map(run => ({line: trace(run), area: kind==='area'?fill(run):null})),
      previousPaths:previousSegments.filter(run=>run.length>1).map(run=>trace(run)),
      previousDots:previousSegments.filter(run=>run.length===1).map(run=>run[0]),
      dots: segments.filter(run => run.length === 1).map(run => run[0]),
    };
  },[points,comparison,first,end,scale,wholeValues,kind]);
  if (!hasData&&pageCount===1) return <p role="status" className="omni-chart-empty">{t('No values for this period')}</p>;

  const last = visibleRows.length - 1;
  const onPage=(index:number|undefined): index is number=>index!==undefined&&index>=first&&index<end;
  const index = onPage(inspection.active)?inspection.active:undefined;
  const current = index === undefined ? undefined : points[index];
  const reference=index===undefined?undefined:comparison?.[index];
  const currentX = index === undefined ? 50 : geometry.x[index-first];
  const currentY = current?.value == null ? 50 : geometry.y(current.value);
  const stroke = accent || chartColor(0, dark, presentation.palette, presentation.customColors);
  const referenceColor=dark?'#A1B1C9':'#72839A';
  function detailAt(at:number){
    const point=points[at],prior=comparison?.[at];
    const values:InspectionDetail['values']=[
      {value:point.value===null?t('No value'):format(point.value),color:stroke},
    ];
    if(prior)values.push({label:(t('Previous ·') + ' ')+label(locale,prior.name,true),value:prior.value===null?t('No value'):format(prior.value),color:referenceColor});
    return {label:label(locale,point.name,true),values};
  }

  return <div className="omni-chart-timeline">
    {target!==null&&<span className="omni-chart-target">{t('Target') + ' '}{format(target)}</span>}
    <div className="omni-chart-timeline__grid" style={showAxis?undefined:{gridTemplateColumns:'0 minmax(0,1fr)',columnGap:0}}>
      {showAxis&&<div className="omni-chart-timeline__axis" aria-hidden="true">
        {geometry.ticks.map(tick=><span key={tick} style={{top:geometry.y(tick)+'%'}}>{axisLabel(tick,locale)}</span>)}
      </div>}
      <div className="omni-chart-timeline__plot" role="application" aria-label={title+(' ' + t('· time chart'))}
        {...inspection.keyboard(visibleRows.map((_,i)=>first+i),last)}>
        <svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">
          {kind==='area'&&<defs><linearGradient id={fillId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={stroke} stopOpacity=".23"/><stop offset="100%" stopColor={stroke} stopOpacity=".04"/>
          </linearGradient></defs>}
          {presentation.grid&&geometry.ticks.map(tick=><line key={tick} x1={0} x2={300} y1={geometry.y(tick)} y2={geometry.y(tick)}
            stroke={dark?'#3A4252':'#E6EAF0'} style={{vectorEffect:'non-scaling-stroke'}}/>)}
          {target!==null&&<line x1={0} x2={300} y1={geometry.y(target)} y2={geometry.y(target)}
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
          {visibleRows.map((point,i)=>{
            const left = i === 0 ? 0 : (geometry.x[i-1]+geometry.x[i])/2;
            const right = i === last ? 100 : (geometry.x[i]+geometry.x[i+1])/2;
            return <span key={first+i} style={{left:left+'%',width:(right-left)+'%'}} {...inspection.point(first+i)}
              data-period={point.name}/>;
          })}
        </div>
        <ChartInspectionTooltip enabled={showTooltip} detail={index===undefined?undefined:detailAt(index)} x={currentX} y={currentY}/>
        <ChartInspectionKeyboard hintId={inspection.hintId} detail={onPage(inspection.focused)?detailAt(inspection.focused):undefined}/>
      </div>
      {visibility?.categoryLabels!==false&&<div className="omni-chart-timeline__dates" aria-hidden="true">
        {geometry.dates.map(({i,minor})=>{
          const edge=i===0?'start':i===last?'end':'inside';
          const point=visibleRows[i];
          return <span key={i} data-edge={visibleRows.length===1?'inside':edge} data-minor={minor?'true':'false'}
            style={{left:geometry.x[i]+'%'}} title={showTooltip?label(locale,point.name,true):undefined}>{label(locale,point.name)}</span>;
        })}
      </div>}
    </div>
    {comparison&&showLegend&&<div className="omni-chart-period-legend" aria-label={t('Compared periods')}>
      <span><i aria-hidden="true" style={{borderColor:stroke}}/>{t('Current')}</span>
      <span><i aria-hidden="true" style={{borderColor:referenceColor,borderTopStyle:'dashed'}}/>{t('Previous')}</span>
    </div>}
    <WidgetPager page={page} pageCount={pageCount} first={first} shown={visibleRows.length} total={points.length} setPage={setPage} dark={dark} showRange={visibility?.pagerRange}/>
  </div>;
}
