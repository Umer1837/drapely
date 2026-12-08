import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getToken, setToken, setUnauthorizedHandler } from '../api/client.js';
import { authApi } from '../api/drapely.js';
import { useNotify } from './NotifyContext.jsx';

const AuthContext = createContext(null);

/** Holds the logged-in user and the JWT (stored in the browser). */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const navigate = useNavigate();
  const { showInfo } = useNotify();

  // Restore the session from a saved token.
  useEffect(() => {
    let cancelled = false;
    if (!getToken()) {
      setReady(true);
      return undefined;
    }
    authApi
      .me()
      .then(({ user: current }) => !cancelled && setUser(current))
      .catch(() => !cancelled && setToken(null))
      .finally(() => !cancelled && setReady(true));
    return () => {
      cancelled = true;
    };
  }, []);

  // SDS 8.4: a 401 clears the token and sends the user to Login.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      navigate(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      // After the route change, which clears old banners.
      setTimeout(() => showInfo('Your session has ended. Please log in again.'), 50);
    });
    return () => setUnauthorizedHandler(null);
  }, [navigate, showInfo]);

  const login = useCallback(async (credentials) => {
    const { token, user: loggedIn } = await authApi.login(credentials);
    setToken(token);
    setUser(loggedIn);
    return loggedIn;
  }, []);

  const register = useCallback(async (details) => {
    const { token, user: created } = await authApi.register(details);
    setToken(token);
    setUser(created);
    return created;
  }, []);

  /** FR-09: remove the token; protected pages then redirect to Login. */
  const logout = useCallback(() => {
    authApi.logout().catch(() => {});
    setToken(null);
    setUser(null);
    navigate('/');
  }, [navigate]);

  const updateUser = useCallback((changes) => setUser((current) => (current ? { ...current, ...changes } : current)), []);

  const value = useMemo(
    () => ({
      user,
      ready,
      isCustomer: user?.role === 'customer',
      isAdmin: user?.role === 'admin',
      login,
      register,
      logout,
      updateUser,
    }),
    [user, ready, login, register, logout, updateUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
