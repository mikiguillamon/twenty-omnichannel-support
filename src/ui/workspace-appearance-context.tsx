import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { getApplicationVariable, t, useUserId } from 'twenty-sdk/front-component';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { normalizeDashboardTheme, type DashboardTheme } from '../lib/dashboard-theme.ts';
import { parseWorkspaceAppearance, WORKSPACE_APPEARANCE_ROUTE, WORKSPACE_APPEARANCE_VARIABLE } from '../lib/workspace-appearance.ts';

const AppearanceContext = createContext<{
  theme: DashboardTheme | undefined;
  applySavedTheme: (theme: DashboardTheme | undefined) => void;
} | null>(null);

export function useWorkspaceAppearance() {
  return useContext(AppearanceContext);
}

// Twenty supplies public variables to each workspace's worker before the first render.
// An empty snapshot can predate an administrator's first save in this session.
function initialAppearance() {
  try {
    const theme = parseWorkspaceAppearance(getApplicationVariable(WORKSPACE_APPEARANCE_VARIABLE));
    return theme ? { theme } : null;
  } catch {
    return null;
  }
}

function LoadWorkspaceAppearance({ children, signedIn }: { children: ReactNode; signedIn: boolean }) {
  const [appearance, setAppearance] = useState<{ theme?: DashboardTheme } | null>(() =>
    signedIn ? initialAppearance() : null);
  const load = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    load.current = controller;
    const fallback = () => setAppearance(current => current ?? {});
    // Bound the wait even if the host never supplies a user or the request stalls.
    const timeout = setTimeout(() => {
      if (controller.signal.aborted) return;
      controller.abort();
      fallback();
    }, 5500);

    if (signedIn) {
      void new RestApiClient().get<{ theme?: unknown }>('/s' + WORKSPACE_APPEARANCE_ROUTE, { signal: controller.signal })
        .then(result => {
          if (controller.signal.aborted) return;
          const theme = normalizeDashboardTheme(result.theme);
          if (theme || result.theme === null) {
            // Preserve the theme reference when revalidation confirms the worker snapshot.
            setAppearance(current => current && JSON.stringify(current.theme) === JSON.stringify(theme)
              ? current : { theme });
          } else fallback();
        })
        .catch(() => { if (!controller.signal.aborted) fallback(); })
        .finally(() => clearTimeout(timeout));
    }
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [signedIn]);

  const pending = appearance === null;
  return <AppearanceContext.Provider value={{ theme: appearance?.theme, applySavedTheme: next => {
    load.current?.abort();
    setAppearance({ theme: next });
  } }}>
    {pending && <div role="status" style={{ padding: 16, fontSize: 13 }}>{t('Loading…')}</div>}
    {/* Mount data consumers immediately so their requests run alongside appearance. */}
    <div hidden={pending} style={{ display: pending ? 'none' : 'contents' }}>{children}</div>
  </AppearanceContext.Provider>;
}

export function WorkspaceAppearanceBoundary({ children }: { children: ReactNode }) {
  const inherited = useWorkspaceAppearance();
  const userId = useUserId();
  return inherited ? children : <LoadWorkspaceAppearance key={userId} signedIn={Boolean(userId)}>{children}</LoadWorkspaceAppearance>;
}
