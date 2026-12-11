import {
  analysisVisual, color, defaultAppearance, normalizeChartPalette, normalizeChartPresentation,
  type ChartPalette, type WidgetAppearance,
} from './dashboard-advanced-config.ts';
import type { DashboardWidget } from './dashboard-model.ts';

export const DEFAULT_DASHBOARD_ACCENT = '#2E559C';
export type DashboardTheme = { accent?: string } & Partial<ChartPalette>;

const LIGHT = ['#315EAF','#007B72','#98590D','#834D9A','#577333','#A14267','#406F89','#A04738'];
const DARK = ['#98BAFF','#65CDC2','#F1BE80','#D7A7ED','#B4CF74','#F2A5C2','#96CCDA','#F6AB99'];
const PALETTES={
  ocean:{light:['#2166A5','#087D83','#4976C5','#427B92','#4056A0','#2D7178','#3869AA','#426A8E'],dark:['#82BCF4','#63C7C5','#9DAAFF','#86D1E6','#A5B6FF','#78DBDC','#91C1F5','#AAD3EA']},
  forest:{light:['#287B55','#60803A','#087D83','#8D6D31','#3D7043','#477D70','#677D26','#34695B'],dark:['#83D4A5','#B4CF74','#63C7C5','#E5CB85','#98D5A1','#A3DACA','#CADC80','#94CBB9']},
  warm:{light:['#A04D17','#963D78','#A13C3C','#86632C','#B04E56','#87558C','#946C32','#A35A30'],dark:['#F2B374','#EAA7D4','#F2A5A5','#E5CB85','#F2A3B4','#D9B3EE','#F0CD83','#F0B18B']},
  mono:{light:['#43566F','#61748D','#35475D','#6D8095','#53657C','#71859B','#3D526B','#657B91'],dark:['#C2D0E0','#9CADC3','#D5DFEC','#869DB8','#B4C7DC','#A7B7CB','#D2E0F2','#91A7BF']},
} as const;
export function chartColor(
  index: number, dark: boolean, theme: ChartPalette['palette'] = 'auto', customColors?: readonly string[],
): string {
  const colors = theme === 'custom' && customColors?.length ? customColors
    : theme === 'auto' || theme === 'custom' ? (dark ? DARK : LIGHT)
    : PALETTES[theme][dark ? 'dark' : 'light'];
  return colors[index % colors.length];
}

export function normalizeDashboardTheme(input: unknown): DashboardTheme | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const accent = color((input as { accent?: unknown }).accent);
  const { palette, customColors } = normalizeChartPalette(input);
  return accent || palette !== 'auto' || customColors
    ? { ...(accent ? { accent } : {}), ...(palette !== 'auto' ? { palette } : {}), ...(customColors ? { customColors } : {}) }
    : undefined;
}

export function appearanceWithDashboardTheme(
  widget: Pick<DashboardWidget, 'kind' | 'appearance' | 'query'>, theme?: DashboardTheme,
): WidgetAppearance | undefined {
  if (!theme) return widget.appearance;
  const appearance = widget.appearance ?? defaultAppearance();
  const chart = normalizeChartPresentation(appearance.chart);
  const widgetPalette = chart.palette !== 'auto';
  const query = widget.query;
  const multiColor = widget.kind === 'donut'
    || (widget.kind === 'analysis' && query && analysisVisual(query) !== 'kpis'
      && (query.mode === 'metrics' || query.mode === 'grouped') && query.metrics.length > 1);
  const inheritedPalette = !widgetPalette && multiColor && theme.palette && theme.palette !== 'auto';
  const usesKpiTextColor = appearance.foreground && (widget.kind === 'kpi' || (query && analysisVisual(query) === 'kpis'));
  const accent = appearance.accent || (!widgetPalette && !inheritedPalette && !usesKpiTextColor ? theme.accent : '') || '';
  if (accent === appearance.accent && !inheritedPalette) return widget.appearance;
  return {
    ...appearance,
    accent,
    chart: inheritedPalette ? { ...chart, ...normalizeChartPalette(theme) } : chart,
  };
}

export function dashboardAccentText(accent: string): string {
  const channels = [1, 3, 5].map(offset => parseInt(accent.slice(offset, offset + 2), 16) / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return luminance > Math.sqrt(0.0525) - 0.05 ? '#000000' : '#FFFFFF';
}
