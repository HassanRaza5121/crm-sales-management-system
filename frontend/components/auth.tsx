"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { api, type Account } from "@/lib/api";

const storageKey = "relay-session";
type AuthState = { token: string; user: Account } | null;
interface AuthContextValue {
  session: AuthState;
  loading: boolean;
  restoreError: boolean;
  retryRestore: () => void;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthState>(null);
  const [loading, setLoading] = useState(true);
  const [restoreError, setRestoreError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retryRestore = useCallback(() => {
    setRestoreError(false);
    setLoading(true);
    setAttempt((previous) => previous + 1);
  }, []);
  const logout = useCallback(() => {
    window.sessionStorage.removeItem(storageKey);
    window.location.replace("/login");
  }, []);

  useEffect(() => {
    function expire(event: Event) {
      const token = (event as CustomEvent<string>).detail;
      if (token !== window.sessionStorage.getItem(storageKey)) return;
      window.sessionStorage.removeItem(storageKey);
      setSession(null);
      setRestoreError(false);
      setLoading(false);
    }
    window.addEventListener("crm:expired", expire);
    return () => window.removeEventListener("crm:expired", expire);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const token = window.sessionStorage.getItem(storageKey);
    const isCurrent = () =>
      !controller.signal.aborted &&
      token === window.sessionStorage.getItem(storageKey);

    async function restore() {
      try {
        if (token) {
          const user = await api<Account>("/auth/me", {
            token,
            signal: controller.signal,
          });
          if (isCurrent()) setSession({ token, user });
        }
      } catch {
        if (isCurrent()) setRestoreError(true);
      } finally {
        if (isCurrent()) setLoading(false);
      }
    }
    void restore();
    return () => controller.abort();
  }, [attempt]);

  async function login(email: string, password: string) {
    const result = await api<{ accessToken: string; user: Account }>(
      "/auth/login",
      {
        method: "POST",
        body: { email, password },
      },
    );
    window.sessionStorage.setItem(storageKey, result.accessToken);
    setSession({ token: result.accessToken, user: result.user });
    setRestoreError(false);
  }

  return (
    <AuthContext.Provider
      value={{ session, loading, restoreError, retryRestore, login, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("AuthProvider is required");
  return context;
}

export function signInDestination(href: string) {
  const url = new URL(href);
  const next = url.searchParams.get("next");
  if (!next?.startsWith("/")) return "/dashboard";
  try {
    const destination = new URL(next, url.origin);
    if (
      destination.origin === url.origin &&
      !destination.pathname.startsWith("//") &&
      destination.pathname !== "/login"
    )
      return destination.pathname + destination.search + destination.hash;
  } catch {
    return "/dashboard";
  }
  return "/dashboard";
}
