import { normalizeDashboardTheme, type DashboardTheme } from './dashboard-theme.ts';

type Options = {
  read?: (signal: AbortSignal) => Promise<{theme?:unknown}>;
  reveal: () => void;
  apply: (theme: DashboardTheme | undefined) => void;
};

// Signed-in pages already render with the worker snapshot or default colors.
// Only a missing host identity still needs the original reveal deadline.
export function startAppearanceLoad({read, reveal, apply}: Options): AbortController {
  const controller = new AbortController();
  const { signal } = controller;
  const timeout = setTimeout(() => {
    if (!read && !signal.aborted) reveal();
    controller.abort();
  }, 5500);
  const clear = () => {
    clearTimeout(timeout);
    signal.removeEventListener('abort', clear);
  };
  signal.addEventListener('abort', clear, { once: true });
  if (read) {
    void read(signal).then(result => {
      if (signal.aborted) return;
      const theme = normalizeDashboardTheme(result.theme);
      if (theme || result.theme === null) apply(theme);
    }).catch(() => { /* Keep the initial colors if revalidation fails. */ }).finally(clear);
  }
  return controller;
}
