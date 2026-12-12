// Omnichannel runs in full pages, embedded panels and narrow Twenty sidebars.
// Numbers are CSS pixels for React styles and can also be interpolated into scoped CSS.
export const surface = {
  controlHeight: 36,
  controlRadius: 8,
  panelRadius: 12,
  gap: 12,
  sectionGap: 20,
  pagePadding: 'clamp(12px, 2vw, 24px)',
  fieldPadding: '8px 12px',
  buttonPadding: '8px 12px',
} as const;
