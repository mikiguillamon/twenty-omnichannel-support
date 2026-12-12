import { normalizeDashboardTheme, type DashboardTheme } from './dashboard-theme.ts';

type Options = {
  read?: (signal: AbortSignal) => Promise<{theme?:unknown}>;
  reveal: () => void;
  apply: (theme: DashboardTheme | undefined) => void;
};

// A missing snapshot might just mean the workspace uses the default colors.
// Give a fast response a chance to set them before revealing the controls.
// A slower response can still update the colors without remounting the page.
export function startAppearanceLoad({read, reveal, apply}: Options): AbortController {
  const controller = new AbortController();
  const { signal } = controller;
  const revealTimer = read ? setTimeout(() => {
    if (!signal.aborted) reveal();
  }, 300) : undefined;
  const timeout = setTimeout(() => {
    if (!read && !signal.aborted) reveal();
    controller.abort();
  }, 5500);
  const clear = () => {
    clearTimeout(revealTimer);
    clearTimeout(timeout);
    signal.removeEventListener('abort', clear);
  };
  signal.addEventListener('abort', clear, { once: true });
  if (read) {
    void read(signal).then(result => {
      if (signal.aborted) return;
      const theme = normalizeDashboardTheme(result.theme);
      if (theme || result.theme === null) apply(theme);
      else reveal();
    }).catch(() => { if (!signal.aborted) reveal(); }).finally(clear);
  }
  return controller;
}
