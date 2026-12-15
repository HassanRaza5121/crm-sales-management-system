"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { api, type Account } from "@/lib/api";

const storageKey = "relay-session";
type AuthState = { token: string; user: Account } | null;
interface AuthContextValue {
  session: AuthState;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<AuthState>(null);
  const [loading, setLoading] = useState(true);
  const logout = useCallback(() => {
    window.sessionStorage.removeItem(storageKey);
    setSession(null);
    router.replace("/login");
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();
    const token = window.sessionStorage.getItem(storageKey);
    window.addEventListener("crm:expired", logout);
    async function restore() {
      try {
        if (token) {
          const user = await api<Account>("/auth/me", {
            token,
            signal: controller.signal,
          });
          if (!controller.signal.aborted) setSession({ token, user });
        }
      } catch {
        if (!controller.signal.aborted) logout();
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void restore();
    return () => {
      controller.abort();
      window.removeEventListener("crm:expired", logout);
    };
  }, [logout]);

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
    router.replace("/dashboard");
  }

  return (
    <AuthContext.Provider value={{ session, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("AuthProvider is required");
  return context;
}
