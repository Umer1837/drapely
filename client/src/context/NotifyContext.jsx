import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

const NotifyContext = createContext(null);

/**
 * Two consistent places for feedback (SDS 7.4): a dismissible ErrorBanner at
 * the top of the page, and short confirmation toasts.
 */
export function NotifyProvider({ children }) {
  const [banner, setBanner] = useState(null);
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);
  const location = useLocation();

  // A banner belongs to the page it was raised on.
  useEffect(() => {
    setBanner(null);
  }, [location.pathname]);

  const showError = useCallback((errorOrMessage) => {
    const message = typeof errorOrMessage === 'string' ? errorOrMessage : errorOrMessage?.message;
    setBanner({ message: message || 'Something went wrong. Please try again.', tone: 'error' });
  }, []);

  const showInfo = useCallback((message) => setBanner({ message, tone: 'info' }), []);

  const dismissBanner = useCallback(() => setBanner(null), []);

  const toast = useCallback((message, tone = 'success') => {
    const id = nextId.current++;
    setToasts((list) => [...list, { id, message, tone }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 3200);
  }, []);

  const value = useMemo(
    () => ({ banner, toasts, showError, showInfo, dismissBanner, toast }),
    [banner, toasts, showError, showInfo, dismissBanner, toast],
  );
  return <NotifyContext.Provider value={value}>{children}</NotifyContext.Provider>;
}

export function useNotify() {
  const context = useContext(NotifyContext);
  if (!context) throw new Error('useNotify must be used inside NotifyProvider');
  return context;
}
