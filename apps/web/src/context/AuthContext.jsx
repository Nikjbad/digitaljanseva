import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, clearAuthTokens, getAccessToken, setAuthTokens } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    if (!getAccessToken()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiRequest('/auth/me');
      setUser(res.data || null);
    } catch {
      clearAuthTokens();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refreshUser(); }, [refreshUser]);

  const login = async (email, password) => {
    const res = await apiRequest('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    setAuthTokens(res.data.accessToken, res.data.refreshToken);
    setUser(res.data.user);
    return res.data.user;
  };

  const register = async (payload) => {
    const res = await apiRequest('/auth/register', { method: 'POST', body: JSON.stringify(payload) });
    setAuthTokens(res.data.accessToken, res.data.refreshToken);
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = async () => {
    try { await apiRequest('/auth/logout', { method: 'POST' }); } catch {}
    clearAuthTokens();
    setUser(null);
  };

  const hasRole = (...roles) => Boolean(user?.roles?.some((r) => roles.includes(r)));

  return (
    <AuthContext.Provider value={{ user, loading, isAuthenticated: Boolean(user), hasRole, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
