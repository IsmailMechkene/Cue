import { useCallback, useEffect, useState } from 'react';
import type { Settings } from '../types';
import { DEFAULT_SETTINGS } from '../constants/settings';

/**
 * Live settings from the main process (electron/store.cjs). Every window sees the same
 * values: a change anywhere is broadcast back as settings:changed.
 * Outside Electron it keeps the values in local state.
 */
export function useSettings() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  useEffect(() => {
    const api = window.cue?.settings;
    if (!api) return;
    let alive = true;
    api.get().then((s) => alive && setSettings(s));
    const off = api.onChange(setSettings);
    return () => {
      alive = false;
      off();
    };
  }, []);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...patch }));
    window.cue?.settings.set(patch);
  }, []);

  return [settings, update] as const;
}
