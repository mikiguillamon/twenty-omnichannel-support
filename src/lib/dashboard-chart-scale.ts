/** A zero-inclusive scale shared by all Cartesian chart renderers. */
export type ChartValue = number | null;
export type ChartScale = { min: number; max: number; zero: number; position: (value: number) => number };

export function chartScale(values: Iterable<ChartValue>,bounds:{minimum?:number|null;maximum?:number|null;target?:number|null}={}): ChartScale {
  let min = Math.min(0,typeof bounds.minimum==='number'&&Number.isFinite(bounds.minimum)?bounds.minimum:0);
  let max = Math.max(0,typeof bounds.maximum==='number'&&Number.isFinite(bounds.maximum)?bounds.maximum:0,typeof bounds.target==='number'&&Number.isFinite(bounds.target)?bounds.target:0);
  for (const value of values) {
    if (value === null || !Number.isFinite(value)) continue;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  if (min === max) max = 1;
  // Use the ordinary range when finite. Normalize only for extreme ranges
  // whose subtraction would overflow.
  const range = max - min;
  const magnitude = Math.max(Math.abs(min), Math.abs(max));
  const low = min / magnitude, high = max / magnitude;
  const position = (value: number) => {
    if (value <= min) return 0;
    if (value >= max) return 100;
    const fraction = Number.isFinite(range)
      ? (value - min) / range
      : (value / magnitude - low) / (high - low);
    return Math.min(100, Math.max(0, 100 * fraction));
  };
  return { min, max, zero: position(0), position };
}

export function barGeometry(value: ChartValue, scale: ChartScale): { start: number; size: number } | null {
  if (value === null || !Number.isFinite(value)) return null;
  const end = scale.position(value);
  return { start: Math.min(scale.zero, end), size: Math.abs(end - scale.zero) };
}

export function chartSegments<T extends { value: ChartValue }>(points: readonly T[]): { index: number; value: number }[][] {
  const segments: { index: number; value: number }[][] = [];
  let active: { index: number; value: number }[] | undefined;
  points.forEach((point, index) => {
    if (point.value === null || !Number.isFinite(point.value)) { active = undefined; return; }
    if (!active) { active = []; segments.push(active); }
    active.push({ index, value: point.value });
  });
  return segments;
}

/** Stacking is a part-to-whole encoding; independent averages or repeated
 * measures of the same population cannot be represented as additive parts. */
export function canStackMetrics(operations:readonly string[],fields:readonly string[],overlap:boolean):boolean{
  return !overlap&&operations.length>=2&&operations.length===fields.length&&operations.every(value=>value==='sum')&&fields.every(Boolean)&&new Set(fields).size===fields.length;
}
export function stackChartValues(rows:readonly (readonly ChartValue[])[],percent:boolean):{start:number;end:number}[][]|null{
  if(!rows.length||!rows[0].length||rows.some(row=>row.length!==rows[0].length))return null;
  const output:{start:number;end:number}[][]=[];
  for(const row of rows){
    if(row.some(value=>value===null||!Number.isFinite(value)||value<0))return null;
    const values=row as readonly number[],total=values.reduce((sum,value)=>sum+value,0);
    if(!Number.isFinite(total))return null;
    let previous=0;
    const segments=values.map(value=>{
      const start=percent&&total>0?100*(previous/total):previous;
      previous+=value;
      const end=percent&&total>0?100*(previous/total):previous;
      return {start,end};
    });
    output.push(segments);
  }
  return output;
}
export function donutSegments(values:readonly number[]):{start:number;size:number}[]|null{
  if(!values.length||values.some(value=>!Number.isFinite(value)||value<0))return null;
  const total=values.reduce((sum,value)=>sum+value,0);
  if(!Number.isFinite(total)||total<=0)return null;
  let previous=0;
  return values.map(value=>{const start=100*(previous/total);previous+=value;return {start,size:100*(value/total)};});
}
