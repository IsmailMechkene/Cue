import { useCallback, useEffect, useState } from 'react';

/** The app-wide Pause flag (island, sidebar, tray menu). */
export function usePaused() {
  const [paused, setPausedState] = useState(false);

  useEffect(() => {
    const api = window.cue?.app;
    if (!api) return;
    api.getPaused().then(setPausedState);
    return api.onPausedChange(setPausedState);
  }, []);

  const setPaused = useCallback((value: boolean) => {
    setPausedState(value);
    window.cue?.app.setPaused(value);
  }, []);

  return [paused, setPaused] as const;
}
