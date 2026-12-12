import { surface } from './surface-tokens.ts';
import type { CSSProperties } from 'react';
import { t } from 'twenty-sdk/front-component';
import { MAX_PALETTE_COLORS, type ChartPalette } from '../lib/dashboard-advanced-config.ts';
import { chartColor, DEFAULT_DASHBOARD_ACCENT, normalizeDashboardTheme, type DashboardTheme } from '../lib/dashboard-theme.ts';

type Styles = { field: CSSProperties; btn: CSSProperties };

const colorField: CSSProperties = {
  display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 4, minWidth: 0, fontSize: 13, fontWeight: 550,
};
const colorInput: CSSProperties = {
  boxSizing: 'border-box', minHeight: surface.controlHeight, width: surface.controlHeight, flex: 'none',
  padding: 2, border: '1px solid var(--omni-rule, var(--omni-line))', borderRadius: surface.controlRadius,
  background: 'transparent', cursor: 'pointer',
};
const colorCode: CSSProperties = { fontSize: 12, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' };

function PaletteSwatches({ colors }: { colors: readonly string[] }) {
  return <div aria-hidden="true" style={{ display: 'flex', gap: 2, borderRadius: 6, overflow: 'hidden' }}>
    {colors.map((color, index) => <span key={index} style={{ background: color, flex: 1, height: 20 }} />)}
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
    ['auto', inherited ? t('Use workspace palette') : t('Automatic')],
    ['ocean', t('Ocean')], ['forest', t('Forest')], ['warm', t('Warm')],
    ['mono', t('Monochrome')], ['custom', t('Custom palette')],
  ] as const;
  const effective = value.palette === 'auto' ? inherited ?? value : value;
  const swatches = effective.palette === 'custom' && effective.customColors?.length
    ? effective.customColors
    : Array.from({ length: 8 }, (_, index) => chartColor(index, dark, effective.palette));
  const custom = value.customColors ?? swatches.slice(0, 4);
  return <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
    <label style={colorField}>{t('Palette')}
      <select aria-label={t('Palette')} style={field} value={value.palette} onChange={event => {
        const palette = event.target.value as ChartPalette['palette'];
        onChange({ ...value, palette, ...(palette === 'custom' ? { customColors: custom } : {}) });
      }}>
        {options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    <PaletteSwatches colors={swatches} />
    {value.palette === 'custom' && <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, max(140px, 50% - 4px)), 1fr))', gap: 8 }}>
        {custom.map((color, index) => <div key={index} style={{ display: 'flex', gap: 6, alignItems: 'center', minWidth: 0 }}>
          <input type="color" aria-label={t('Palette color {number}', { number: index + 1 })}
            value={color} style={colorInput}
            onChange={event => onChange({ ...value, customColors: custom.map((item, i) => i === index ? event.target.value : item) })} />
          <span style={colorCode}>{color.toUpperCase()}</span>
          {custom.length > 2 && <button type="button" style={{ ...btn, padding: 4, display: 'grid', placeItems: 'center', minWidth: 32, marginInlineStart: 'auto' }}
            aria-label={t('Remove palette color {number}', { number: index + 1 })}
            onClick={() => onChange({ ...value, customColors: custom.filter((_, i) => i !== index) })}>
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M3 3l10 10M13 3L3 13" />
            </svg>
          </button>}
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

export function WorkspaceColorFields({ theme, dark = false, onChange, styles }: {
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
  return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 294px), 1fr))', gap: 24 }}>
      <div style={{ display: 'grid', alignContent: 'start', gap: 8, minWidth: 0 }}>
        <label style={colorField}>{t('Primary color')}
          <select aria-label={t('Primary color')} style={field} value={accent ? preset ?? 'custom' : ''} onChange={event => {
            change({ accent: event.target.value === 'custom' ? '#315EAF' : event.target.value });
          }}>
            <option value="">{t('Automatic')}</option>
            {presets.map(([color, label]) => <option key={color} value={color}>{label}</option>)}
            <option value="custom">{t('Custom color')}</option>
          </select>
        </label>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <input type="color" aria-label={t('Custom primary color')} value={accent || DEFAULT_DASHBOARD_ACCENT}
            onChange={event => change({ accent: event.target.value })} style={{ ...colorInput, width: 44 }} />
          <span style={colorCode}>{(accent || DEFAULT_DASHBOARD_ACCENT).toUpperCase()}</span>
          {accent && <button type="button" style={btn} onClick={() => change({ accent: '' })}>{t('Reset')}</button>}
        </div>
        <p style={{ margin: 0, fontSize: 12, color: 'var(--omni-muted)' }}>{t('Default color for Omnichannel buttons, icons, and single-series charts.')}</p>
      </div>
      <div>
        <DashboardPaletteEditor value={{ palette: theme?.palette ?? 'auto', customColors: theme?.customColors }} dark={dark} onChange={change} styles={styles} />
        <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--omni-muted)' }}>{t('Colors for charts with multiple categories or series.')}</p>
      </div>
  </div>;
}
