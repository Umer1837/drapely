import { useEffect, useState } from 'react';
import { tryOnApi } from '../api/drapely.js';

/**
 * Try-on photos and results are private (NFR-09), so an <img src> cannot load
 * them directly. This fetches the image with the JWT and returns an object URL.
 */
export function useAuthedImage(sessionId, kind, enabled = true) {
  const [url, setUrl] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!sessionId || !enabled) {
      setUrl(null);
      return undefined;
    }
    const controller = new AbortController();
    let objectUrl = null;
    setError(null);
    tryOnApi
      .image(sessionId, kind, controller.signal)
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') setError(err);
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [sessionId, kind, enabled]);

  return { url, error };
}
