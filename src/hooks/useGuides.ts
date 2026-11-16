import { useEffect, useState } from 'react';
import type { StoredGuide } from '../types';

/** Saved guides, most recently run first (electron/store.cjs). */
export function useGuides() {
  const [guides, setGuides] = useState<StoredGuide[]>([]);

  useEffect(() => {
    const api = window.cue?.guides;
    if (!api) return;
    let alive = true;
    api.list().then((g) => alive && setGuides(g));
    const off = api.onChange(setGuides);
    return () => {
      alive = false;
      off();
    };
  }, []);

  return guides;
}
