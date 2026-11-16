import { useEffect, useState } from 'react';
import type { UpdateStatus } from '../types';

/** Auto-update state from the main process; 'unsupported' outside a packaged build. */
export function useUpdates() {
  const [status, setStatus] = useState<UpdateStatus>({ state: 'unsupported' });

  useEffect(() => {
    const api = window.cue?.updates;
    if (!api) return;
    let alive = true;
    api.status().then((s) => alive && setStatus(s));
    const off = api.onChange(setStatus);
    return () => {
      alive = false;
      off();
    };
  }, []);

  return status;
}
