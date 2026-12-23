import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, getToken, setToken } from "./api.js";

const AuthCtx = createContext(null);
export const DEFAULT_PREFS = { voice: "", speechRate: 1, holdMs: 900, minConfidence: 0.7, autoSpace: true };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getToken()) { setReady(true); return; }
    api("/auth/me").then((d) => setUser(d.user)).catch(() => setToken(null)).finally(() => setReady(true));
  }, []);

  const login = useCallback(async (email, password) => {
    const d = await api("/auth/login", { method: "POST", body: { email, password } });
    setToken(d.token); setUser(d.user);
  }, []);
  const register = useCallback(async (name, email, password) => {
    const d = await api("/auth/register", { method: "POST", body: { name, email, password } });
    setToken(d.token); setUser(d.user);
  }, []);
  const logout = useCallback(() => { setToken(null); setUser(null); }, []);
  const savePrefs = useCallback(async (prefs) => {
    if (!getToken()) return;
    const d = await api("/auth/me/preferences", { method: "PATCH", body: prefs });
    setUser(d.user);
  }, []);

  const value = useMemo(() => ({
    user, ready, login, register, logout, savePrefs,
    prefs: { ...DEFAULT_PREFS, ...(user?.preferences || {}) },
  }), [user, ready, login, register, logout, savePrefs]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
