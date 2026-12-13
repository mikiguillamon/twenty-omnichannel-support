import { dashboardAccentText, normalizeDashboardTheme, type DashboardTheme } from './dashboard-theme.ts';

export const WORKSPACE_APPEARANCE_VARIABLE = 'OMNICHANNEL_WORKSPACE_APPEARANCE';
export const WORKSPACE_APPEARANCE_ROUTE = '/omnichannel/v1/appearance';

export function parseWorkspaceAppearance(value: unknown): DashboardTheme | undefined {
  if (typeof value !== 'string' || value.length > 512 || !value) return undefined;
  try {
    return normalizeDashboardTheme(JSON.parse(value));
  } catch {
    return undefined;
  }
}

export function serializeWorkspaceAppearance(theme: DashboardTheme | undefined): string {
  const validated = normalizeDashboardTheme(theme);
  return validated ? JSON.stringify(validated) : '';
}

function channels(color: string) {
  return [1, 3, 5].map(offset => parseInt(color.slice(offset, offset + 2), 16));
}

function mix(from: string, to: string, amount: number): string {
  const target = channels(to);
  return '#' + channels(from).map((value, i) => Math.round(value + (target[i] - value) * amount)
    .toString(16).padStart(2, '0')).join('');
}

function luminance(color: string): number {
  const linear = channels(color).map(channel => channel / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

export function workspaceAccentStyles(accent: string, surface: string) {
  const backgroundLuminance = luminance(surface);
  const contrastBase = dashboardAccentText(surface);
  const contrast = (candidate: string) => {
    const foreground = luminance(candidate);
    return (Math.max(foreground, backgroundLuminance) + 0.05) /
      (Math.min(foreground, backgroundLuminance) + 0.05);
  };
  const accentContrast = contrast(accent);
  const ink = accentContrast >= 4.5 ? accent.toLowerCase() : [0.2, 0.4, 0.6, 0.8, 1]
    .map(amount => mix(accent, contrastBase, amount))
    .find(candidate => contrast(candidate) >= 4.5) ?? contrastBase;
  // Keep data marks in the chosen color unless they nearly disappear into the tile.
  const dataAccent = accentContrast < 1.25 ? ink : accent;
  return { accent, dataAccent, onAccent: dashboardAccentText(accent), ink, subtle: mix(surface, ink, 0.13) };
}

export function workspacePrimary(theme: DashboardTheme | undefined, fallback: string) {
  const background = theme?.accent ?? fallback;
  return { background, borderColor: background, color: theme?.accent ? dashboardAccentText(background) : '#FFFFFF' };
}
