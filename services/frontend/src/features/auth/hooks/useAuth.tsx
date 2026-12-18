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
import { setUnauthorizedHandler } from "@/lib/authEvents";
import type { AuthContextValue, AuthPhase } from "@/types/api/auth";
import {
  AUTH_STATUS_ERROR_MESSAGE,
  fetchAuthStatus,
  isAbortError,
  loginTeacher,
  logoutTeacher,
  refreshTeacherSession,
  resolveAuthErrorMessage,
} from "../services/auth";

type AuthState = {
  phase: AuthPhase;
  enabled: boolean;
  error: string | null;
};

const INITIAL_STATE: AuthState = {
  phase: "loading",
  enabled: false,
  error: null,
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<AuthState>(INITIAL_STATE);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    const checkStatus = async () => {
      try {
        const status = await fetchAuthStatus(controller.signal);
        if (cancelled || controller.signal.aborted) {
          return;
        }

        if (!status.enabled || status.authenticated) {
          setState({
            phase: "authenticated",
            enabled: status.enabled,
            error: null,
          });
          return;
        }

        const refreshed = await refreshTeacherSession();
        if (cancelled || controller.signal.aborted) {
          return;
        }

        setState({
          phase: refreshed ? "authenticated" : "unauthenticated",
          enabled: true,
          error: null,
        });
      } catch (err: unknown) {
        if (cancelled || controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setState({
          phase: "error",
          enabled: true,
          error: resolveAuthErrorMessage(err, AUTH_STATUS_ERROR_MESSAGE),
        });
      }
    };

    void checkStatus();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [attempt]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setState((prev) => {
        if (prev.phase === "unauthenticated" && prev.enabled) {
          return prev;
        }
        return { phase: "unauthenticated", enabled: true, error: null };
      });
    });

    return () => {
      setUnauthorizedHandler(null);
    };
  }, []);

  const login = useCallback(async (password: string) => {
    await loginTeacher(password);
    setState({ phase: "authenticated", enabled: true, error: null });
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutTeacher();
    } catch {
      // Даже при сетевом сбое переводим клиент в неаутентифицированное состояние.
    }
    setState({ phase: "unauthenticated", enabled: true, error: null });
  }, []);

  const retry = useCallback(() => {
    setState(INITIAL_STATE);
    setAttempt((prev) => prev + 1);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      phase: state.phase,
      enabled: state.enabled,
      error: state.error,
      login,
      logout,
      retry,
    }),
    [state, login, logout, retry],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth должен использоваться внутри AuthProvider");
  }
  return ctx;
}
