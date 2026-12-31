"use client";

import { useEffect, useSyncExternalStore } from "react";
import { authApi, getApiStatus } from "@/lib/api";
import {
  SessionEndedError,
  clearTokens,
  getServerSession,
  getSession,
  onExternalSessionChange,
  readTokens,
  saveTokens,
  setSession,
  subscribeSession,
  syncMarker,
} from "@/lib/session";
import type { LoginRequest, UserProfile } from "@/lib/types";

let loading: Promise<void> | null = null;

/** Saklanan token'la profili okur. Yalnız sunucu "token geçersiz" derse oturum silinir. */
export function loadSession(): Promise<void> {
  loading ??= (async () => {
    if (!readTokens()) {
      clearTokens();
      return;
    }
    syncMarker();
    try {
      setSession({ status: "authenticated", user: await authApi.getProfile() });
    } catch (error) {
      if (error instanceof SessionEndedError || getApiStatus(error) === 401) clearTokens();
      else setSession({ status: "unreachable", user: null });
    }
  })().finally(() => {
    loading = null;
  });
  return loading;
}

export async function login(credentials: LoginRequest, remember: boolean): Promise<void> {
  const tokens = await authApi.login(credentials);
  saveTokens({ access: tokens.access_token, refresh: tokens.refresh_token }, remember);
  setSession({ status: "authenticated", user: await authApi.getProfile() });
}

export async function logout(): Promise<void> {
  const refresh = readTokens()?.refresh;
  try {
    await authApi.logout(refresh ? { refresh_token: refresh } : undefined);
  } catch {
    // Sunucuya ulaşılamasa da bu tarayıcıdaki oturum kapanır.
  } finally {
    clearTokens();
  }
}

export function setProfile(user: UserProfile): void {
  setSession({ status: "authenticated", user });
}

export function useAuth() {
  const session = useSyncExternalStore(subscribeSession, getSession, getServerSession);

  useEffect(() => {
    if (getSession().status === "loading") void loadSession();
    return onExternalSessionChange(() => void loadSession());
  }, []);

  return {
    status: session.status,
    user: session.user,
    isAuthenticated: session.status === "authenticated",
    isLoading: session.status === "loading",
  };
}
