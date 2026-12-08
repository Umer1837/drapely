import { createContext, useCallback, useContext, useMemo, useState } from 'react';

export const MAX_COMPARE = 4;
export const COMPARE_LIMIT_MESSAGE = `You can compare up to ${MAX_COMPARE} products.`;
const STORAGE_KEY = 'drapely.compare';

const CompareContext = createContext(null);

function load() {
  try {
    const ids = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(ids) ? ids.filter(Number.isInteger).slice(0, MAX_COMPARE) : [];
  } catch {
    return [];
  }
}

function save(ids) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Storage blocked: the list still works until the page reloads.
  }
}

/**
 * The comparison list (UC-04). It lives in the browser so Guests can compare
 * too; the server checks the same 4-product limit (BR-04).
 */
export function CompareProvider({ children }) {
  const [ids, setIds] = useState(load);

  const update = useCallback((next) => {
    setIds(next);
    save(next);
  }, []);

  /** @returns {{ok: boolean, message?: string}} */
  const add = useCallback(
    (productId) => {
      if (ids.includes(productId)) return { ok: true }; // UC-04 2b: unchanged
      if (ids.length >= MAX_COMPARE) return { ok: false, message: COMPARE_LIMIT_MESSAGE }; // FR-24
      update([...ids, productId]);
      return { ok: true };
    },
    [ids, update],
  );

  const remove = useCallback((productId) => update(ids.filter((id) => id !== productId)), [ids, update]);
  const removeMany = useCallback((gone) => update(ids.filter((id) => !gone.includes(id))), [ids, update]);
  const clear = useCallback(() => update([]), [update]);
  const has = useCallback((productId) => ids.includes(productId), [ids]);

  const value = useMemo(() => ({ ids, count: ids.length, add, remove, removeMany, clear, has }), [ids, add, remove, removeMany, clear, has]);
  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>;
}

export function useCompare() {
  const context = useContext(CompareContext);
  if (!context) throw new Error('useCompare must be used inside CompareProvider');
  return context;
}
