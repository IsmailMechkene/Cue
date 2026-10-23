import { useEffect, useState } from 'react';

/** Whether the current Electron window is maximised. Always false outside Electron. */
export function useWindowMaximized() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => window.cue?.window.onMaximizedChange(setMaximized), []);

  return maximized;
}
