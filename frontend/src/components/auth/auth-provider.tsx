"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, clearCsrfToken, fetchCsrfToken } from "@/services/api";
import { Skeleton } from "@/components/ui/skeleton";
import type { AuthUser, Profile } from "@/types";

interface AuthState {
  user: AuthUser | null;
  profile: Profile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await api<{ user: AuthUser; profile: Profile | null }>("/auth/me");
      setUser(data.user);
      setProfile(data.profile);
    } catch {
      setUser(null);
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api<{ user: AuthUser; profile: Profile | null }>("/auth/me")
      .then((data) => {
        if (cancelled) return;
        setUser(data.user);
        setProfile(data.profile);
      })
      .catch(() => {
        if (cancelled) return;
        setUser(null);
        setProfile(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      await fetchCsrfToken(true);
      await api<{ user: AuthUser }>("/auth/login", {
        method: "POST",
        body: { email, password },
      });
      clearCsrfToken();
      await refresh();
    },
    [refresh],
  );

  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST", body: {} });
    } finally {
      clearCsrfToken();
      setUser(null);
      setProfile(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, profile, loading, login, logout, refresh }),
    [user, profile, loading, login, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Redirects to /admin/login when the session check comes back empty. */
export function AuthGuard({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  useEffect(() => {
    // window.location instead of useRouter: the router hook is runtime
    // data that breaks prerendering of dynamic admin routes (Next 16).
    if (!loading && !user) window.location.replace("/admin/login");
  }, [loading, user]);

  if (loading || !user) {
    return (
      <div
        className="flex min-h-screen items-center justify-center bg-canvas px-4"
        role="status"
        aria-label="Checking session"
      >
        <div className="w-full max-w-sm space-y-3">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
