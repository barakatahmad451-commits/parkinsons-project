import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { apiLogout, apiMe, clearToken, getToken, setToken, setUnauthorizedHandler } from "../utils/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  // When the server says our token is no longer valid, sign out locally.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearToken();
      setUser(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // On first load, check the saved token.
  useEffect(() => {
    let cancelled = false;
    if (!getToken()) {
      setReady(true);
      return undefined;
    }
    apiMe()
      .then((res) => {
        if (!cancelled) setUser(res.user);
      })
      .catch((err) => {
        if (err.status === 401 || err.status === 403) clearToken();
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback((token, nextUser) => {
    setToken(token);
    setUser(nextUser);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await apiLogout();
    } catch {
      /* the local sign-out still happens */
    }
    clearToken();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, ready, signIn, signOut, setUser, isAdmin: user?.role === "admin" }),
    [user, ready, signIn, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
