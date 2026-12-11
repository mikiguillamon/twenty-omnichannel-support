import type { CSSProperties } from 'react';
import { t } from 'twenty-sdk/front-component';
import { MAX_PALETTE_COLORS, type ChartPalette } from '../lib/dashboard-advanced-config.ts';
import { chartColor, DEFAULT_DASHBOARD_ACCENT, normalizeDashboardTheme, type DashboardTheme } from '../lib/dashboard-theme.ts';

type Styles = { field: CSSProperties; btn: CSSProperties };

function PaletteSwatches({ colors }: { colors: readonly string[] }) {
  return <div aria-hidden="true" style={{ display: 'flex', gap: 2, borderRadius: 5, overflow: 'hidden' }}>
    {colors.map((color, index) => <span key={index} style={{ background: color, flex: 1, height: 12 }} />)}
  </div>;
}

export function DashboardPaletteEditor({ value, inherited, dark, onChange, styles }: {
  value: ChartPalette;
  inherited?: ChartPalette;
  dark: boolean;
  onChange: (palette: ChartPalette) => void;
  styles: Styles;
}) {
  const { field, btn } = styles;
  const options = [
    ['auto', inherited ? t('Use dashboard palette') : t('Automatic')],
    ['ocean', t('Ocean')], ['forest', t('Forest')], ['warm', t('Warm')],
    ['mono', t('Monochrome')], ['custom', t('Custom palette')],
  ] as const;
  const effective = value.palette === 'auto' ? inherited ?? value : value;
  const swatches = effective.palette === 'custom' && effective.customColors?.length
    ? effective.customColors
    : Array.from({ length: 8 }, (_, index) => chartColor(index, dark, effective.palette));
  const custom = value.customColors ?? swatches.slice(0, 4);
  return <div style={{ display: 'grid', gap: 7 }}>
    <label style={{ fontSize: 12 }}>{t('Palette')}
      <select aria-label={t('Palette')} style={field} value={value.palette} onChange={event => {
        const palette = event.target.value as ChartPalette['palette'];
        onChange({ ...value, palette, ...(palette === 'custom' ? { customColors: custom } : {}) });
      }}>
        {options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    <PaletteSwatches colors={swatches} />
    {value.palette === 'custom' && <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 5 }}>
        {custom.map((color, index) => <div key={index} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <input type="color" aria-label={t('Palette color {number}', { number: index + 1 })}
            value={color} style={{ width: 35, minHeight: 34, padding: 2 }}
            onChange={event => onChange({ ...value, customColors: custom.map((item, i) => i === index ? event.target.value : item) })} />
          <span style={{ fontSize: 11 }}>{color.toUpperCase()}</span>
          {custom.length > 2 && <button type="button" style={{ ...btn, paddingInline: 6 }}
            aria-label={t('Remove palette color {number}', { number: index + 1 })}
            onClick={() => onChange({ ...value, customColors: custom.filter((_, i) => i !== index) })}>×</button>}
        </div>)}
      </div>
      {custom.length < MAX_PALETTE_COLORS && <div>
        <button type="button" style={btn} onClick={() => onChange({
          ...value, customColors: [...custom, chartColor(custom.length, dark)],
        })}>{t('Add palette color')}</button>
      </div>}
    </>}
  </div>;
}

export function DashboardThemeEditor({ theme, dark = false, onChange, styles }: {
  theme?: DashboardTheme;
  dark?: boolean;
  onChange: (theme: DashboardTheme | undefined) => void;
  styles: Styles;
}) {
  const { field, btn } = styles;
  const presets = [
    [DEFAULT_DASHBOARD_ACCENT, t('Blue')], ['#007B72', t('Teal')], ['#467340', t('Green')],
    ['#834D9A', t('Purple')], ['#A14267', t('Rose')], ['#A04D17', t('Orange')],
  ] as const;
  const accent = theme?.accent ?? '';
  const preset = presets.find(([color]) => color.toLowerCase() === accent.toLowerCase())?.[0];
  const change = (patch: Partial<DashboardTheme>) => onChange(normalizeDashboardTheme({ ...theme, ...patch }));
  return <details>
    <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 600, paddingBlock: 5 }}>{t('Dashboard colors')}</summary>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 14, marginTop: 8 }}>
      <div style={{ display: 'grid', alignContent: 'start', gap: 7 }}>
        <label style={{ fontSize: 12 }}>{t('Primary color')}
          <select aria-label={t('Primary color')} style={field} value={accent ? preset ?? 'custom' : ''} onChange={event => {
            change({ accent: event.target.value === 'custom' ? '#315EAF' : event.target.value });
          }}>
            <option value="">{t('Automatic')}</option>
            {presets.map(([color, label]) => <option key={color} value={color}>{label}</option>)}
            <option value="custom">{t('Custom color')}</option>
          </select>
        </label>
        <div style={{ display: 'flex', gap: 7, alignItems: 'center', flexWrap: 'wrap' }}>
          <input type="color" aria-label={t('Custom primary color')} value={accent || DEFAULT_DASHBOARD_ACCENT}
            onChange={event => change({ accent: event.target.value })} style={{ width: 44, minHeight: 34, padding: 2 }} />
          <span style={{ fontSize: 12 }}>{(accent || DEFAULT_DASHBOARD_ACCENT).toUpperCase()}</span>
          {accent && <button type="button" style={btn} onClick={() => change({ accent: '' })}>{t('Reset')}</button>}
        </div>
        <p style={{ margin: 0, fontSize: 12 }}>{t('Default color for dashboard buttons and single-series charts.')}</p>
      </div>
      <div>
        <DashboardPaletteEditor value={{ palette: theme?.palette ?? 'auto', customColors: theme?.customColors }} dark={dark} onChange={change} styles={styles} />
        <p style={{ margin: '7px 0 0', fontSize: 12 }}>{t('Colors for charts with multiple categories or series.')}</p>
      </div>
    </div>
  </details>;
}
