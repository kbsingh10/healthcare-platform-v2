import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api, setUnauthorizedHandler, tokenStore } from './api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(tokenStore.get()));

  const logout = useCallback(() => { tokenStore.clear(); setUser(null); }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (!tokenStore.get()) return;
    api.me().then(r => setUser(r.user)).catch(() => tokenStore.clear()).finally(() => setLoading(false));
  }, [logout]);

  const value = useMemo(() => ({
    user,
    loading,
    logout,
    async login(email, password) {
      const r = await api.login({ email, password });
      tokenStore.set(r.token); setUser(r.user); return r.user;
    },
    async register(form) {
      const r = await api.register(form);
      tokenStore.set(r.token); setUser(r.user); return r.user;
    },
  }), [user, loading, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Route guard: sends anonymous users to /login and wrong-role users home.
export function RequireRole({ role, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <p className="container page muted">Loading…</p>;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (role && user.role !== role) {
    return (
      <section className="container page narrow">
        <h1>Access denied</h1>
        <p>Your account does not have permission to view this page.</p>
      </section>
    );
  }
  return children;
}
