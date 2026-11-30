import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  getSupabaseBrowserClient,
  isBrowserSupabaseConfigured,
  setRuntimeSupabaseConfig,
} from '../supabase/client';
import { apiFetch } from '../api/client';
import type { BusinessProfile, IntegrationHealth, WorkspacePayload } from '../../types/voicefirst';

interface AuthState {
  loading: boolean;
  session: Session | null;
  user: User | null;
  health: IntegrationHealth | null;
  businesses: Array<BusinessProfile & { role: string }>;
  activeBusinessId: string | null;
  onboardingCompleted: boolean;
  demoMode: boolean;
  workspace: WorkspacePayload | null;
  workspaceLoading: boolean;
  workspaceError: string | null;
  mapboxAccessToken: string;
  setActiveBusinessId: (id: string) => void;
  enterDemoMode: () => Promise<void>;
  exitDemoMode: () => void;
  refreshWorkspace: (targetBusinessId?: string) => Promise<void>;
  refreshHealth: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [health, setHealth] = useState<IntegrationHealth | null>(null);
  const [businesses, setBusinesses] = useState<Array<BusinessProfile & { role: string }>>([]);
  const [activeBusinessId, setActiveBusinessId] = useState<string | null>(null);
  const [onboardingCompleted, setOnboardingCompleted] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [mapboxAccessToken, setMapboxAccessToken] = useState<string>(
    () =>
      import.meta.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN ||
      import.meta.env.VITE_MAPBOX_ACCESS_TOKEN ||
      '',
  );

  const refreshHealth = useCallback(async () => {
    try {
      const h = await apiFetch<IntegrationHealth>('/api/health');
      setHealth(h);
    } catch {
      // Keep previous health state if network fails temporarily
    }
  }, []);

  const loadWorkspaceForSession = useCallback(
    async (activeSession: Session | null, targetBizId?: string | null) => {
      if (!activeSession) {
        return;
      }
      setWorkspaceLoading(true);
      setWorkspaceError(null);
      try {
        const me = await apiFetch<{
          user: { onboardingCompleted: boolean };
          businesses: Array<BusinessProfile & { role: string }>;
          activeBusiness: BusinessProfile | null;
        }>('/api/me', {
          accessToken: activeSession.access_token,
          businessId: targetBizId ?? undefined,
        });

        setBusinesses(me.businesses);
        setOnboardingCompleted(me.user.onboardingCompleted);

        const resolvedBizId = targetBizId || me.activeBusiness?.id || me.businesses[0]?.id || null;
        setActiveBusinessId(resolvedBizId);

        if (resolvedBizId) {
          const ws = await apiFetch<WorkspacePayload>('/api/workspace', {
            accessToken: activeSession.access_token,
            businessId: resolvedBizId,
          });
          setWorkspace(ws);
        } else {
          setWorkspace({
            isSampleData: false,
            business: null,
            products: [],
            suppliers: [],
            inventory: [],
            recommendations: [],
            sales: [],
            marketing: [],
            catalogues: [],
          });
        }
      } catch (err) {
        setWorkspaceError(err instanceof Error ? err.message : 'Unable to load workspace');
      } finally {
        setWorkspaceLoading(false);
      }
    },
    [],
  );

  const enterDemoMode = useCallback(async () => {
    setDemoMode(true);
    setWorkspaceLoading(true);
    setWorkspaceError(null);
    try {
      const demo = await apiFetch<WorkspacePayload>('/api/demo/workspace');
      setWorkspace(demo);
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Failed to load demo workspace');
    } finally {
      setWorkspaceLoading(false);
    }
  }, []);

  const exitDemoMode = useCallback(() => {
    setDemoMode(false);
    setWorkspace(null);
  }, []);

  useEffect(() => {
    let subscription: { unsubscribe: () => void } | null = null;

    async function bootstrap() {
      await refreshHealth();

      // Hydrate runtime public config (Supabase + Mapbox pk.* token) if injected via server env
      if (!isBrowserSupabaseConfigured() || !mapboxAccessToken) {
        try {
          const pub = await apiFetch<{
            supabaseUrl: string;
            supabasePublishableKey: string;
            appUrl?: string;
            mapboxAccessToken?: string;
          }>('/api/public-config');
          if (!isBrowserSupabaseConfigured() && pub.supabaseUrl && pub.supabasePublishableKey) {
            setRuntimeSupabaseConfig({
              url: pub.supabaseUrl,
              publishableKey: pub.supabasePublishableKey,
              appUrl: pub.appUrl,
            });
          }
          if (pub.mapboxAccessToken) {
            setMapboxAccessToken(pub.mapboxAccessToken);
          }
        } catch {
          // Ignore if public config unavailable
        }
      }

      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        setLoading(false);
        return;
      }

      const {
        data: { session: initialSession },
      } = await supabase.auth.getSession();

      setSession(initialSession);
      if (initialSession) {
        setDemoMode(false);
        await loadWorkspaceForSession(initialSession);
      }
      setLoading(false);

      const { data } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
        setSession(newSession);
        if (newSession) {
          setDemoMode(false);
          await loadWorkspaceForSession(newSession);
        } else {
          setBusinesses([]);
          setActiveBusinessId(null);
          setWorkspace(null);
        }
      });
      subscription = data.subscription;
    }

    bootstrap();
    return () => {
      subscription?.unsubscribe();
    };
  }, [loadWorkspaceForSession, refreshHealth]);

  const refreshWorkspace = useCallback(
    async (targetBusinessId?: string) => {
      if (session) {
        await loadWorkspaceForSession(session, targetBusinessId ?? activeBusinessId);
      } else if (demoMode) {
        await enterDemoMode();
      }
    },
    [activeBusinessId, demoMode, enterDemoMode, loadWorkspaceForSession, session],
  );

  const signOut = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setBusinesses([]);
    setActiveBusinessId(null);
    setWorkspace(null);
    setDemoMode(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        loading,
        session,
        user: session?.user ?? null,
        health,
        businesses,
        activeBusinessId,
        onboardingCompleted,
        demoMode,
        workspace,
        workspaceLoading,
        workspaceError,
        mapboxAccessToken,
        setActiveBusinessId: (id) => {
          setActiveBusinessId(id);
          if (session) {
            void loadWorkspaceForSession(session, id);
          }
        },
        enterDemoMode,
        exitDemoMode,
        refreshWorkspace,
        refreshHealth,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
