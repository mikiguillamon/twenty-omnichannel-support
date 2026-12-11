import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useUserId } from 'twenty-sdk/front-component';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { normalizeDashboardTheme, type DashboardTheme } from '../lib/dashboard-theme.ts';
import { WORKSPACE_APPEARANCE_ROUTE } from '../lib/workspace-appearance.ts';

const AppearanceContext = createContext<{
  theme: DashboardTheme | undefined;
  applySavedTheme: (theme: DashboardTheme | undefined) => void;
} | null>(null);

export function useWorkspaceAppearance() {
  return useContext(AppearanceContext);
}

function LoadWorkspaceAppearance({ children, signedIn }: { children: ReactNode; signedIn: boolean }) {
  const [theme, setTheme] = useState<DashboardTheme>();
  const load = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    load.current = controller;
    void new RestApiClient().get<{ theme?: unknown }>('/s' + WORKSPACE_APPEARANCE_ROUTE, { signal: controller.signal })
      .then(result => {
        if (!controller.signal.aborted) setTheme(normalizeDashboardTheme(result.theme));
      }).catch(() => { /* An unavailable theme never blocks workspace content. */ });
    return () => controller.abort();
  }, [signedIn]);

  return <AppearanceContext.Provider value={{ theme, applySavedTheme: next => {
    load.current?.abort();
    setTheme(next);
  } }}>{children}</AppearanceContext.Provider>;
}

export function WorkspaceAppearanceBoundary({ children }: { children: ReactNode }) {
  const inherited = useWorkspaceAppearance();
  const userId = useUserId();
  return inherited ? children : <LoadWorkspaceAppearance key={userId} signedIn={Boolean(userId)}>{children}</LoadWorkspaceAppearance>;
}
