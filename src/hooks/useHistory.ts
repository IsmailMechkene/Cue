import { useEffect, useState } from 'react';
import type { HistoryEntry } from '../types';

/** Saved questions and answers, newest first (electron/store.cjs). Empty outside Electron. */
export function useHistory() {
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  useEffect(() => {
    const api = window.cue?.history;
    if (!api) return;
    let alive = true;
    api.list().then((h) => alive && setHistory(h));
    const off = api.onChange(setHistory);
    return () => {
      alive = false;
      off();
    };
  }, []);

  return history;
}
