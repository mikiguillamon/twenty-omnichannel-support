/** A zero-inclusive scale shared by all Cartesian chart renderers. */
export type ChartValue = number | null;
export type ChartScale = { min: number; max: number; zero: number; position: (value: number) => number };

export function chartScale(values: Iterable<ChartValue>): ChartScale {
  let min = 0, max = 0;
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
