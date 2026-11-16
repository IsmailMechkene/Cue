type CueThemeSource = 'system' | 'light' | 'dark';

/** API exposed by electron/preload.cjs. Undefined when the UI runs in a plain browser. */
interface CueBridge {
  window: {
    minimize: () => void;
    toggleMaximize: () => void;
    close: () => void;
    onMaximizedChange: (callback: (maximized: boolean) => void) => () => void;
  };
  app: {
    openMain: () => void;
    getVersion: () => Promise<string>;
    getPaused: () => Promise<boolean>;
    setPaused: (paused: boolean) => void;
    onPausedChange: (callback: (paused: boolean) => void) => () => void;
  };
  settings: {
    get: () => Promise<import('./types').Settings>;
    set: (patch: Partial<import('./types').Settings>) => Promise<import('./types').Settings>;
    onChange: (callback: (settings: import('./types').Settings) => void) => () => void;
  };
  history: {
    list: () => Promise<import('./types').HistoryEntry[]>;
    clear: () => void;
    onChange: (callback: (history: import('./types').HistoryEntry[]) => void) => () => void;
  };
  theme: {
    get: () => Promise<CueThemeSource>;
    set: (source: CueThemeSource) => void;
  };
  cursor: {
    get: () => Promise<import('./types').CursorSnapshot>;
    onState: (callback: (snap: import('./types').CursorSnapshot) => void) => () => void;
    onLevel: (callback: (level: number) => void) => () => void;
  };
  overlay: {
    onInit: (callback: (info: { displayId: number; bounds: import('./types').Rect }) => void) => () => void;
    onPointer: (callback: (point: { x: number; y: number } | null) => void) => () => void;
    setInteractive: (interactive: boolean) => void;
  };
  guide: {
    action: (kind: 'next' | 'stop' | 'confirm') => void;
  };
  popover: {
    hide: () => void;
    onOpening: (callback: () => void) => () => void;
    ready: () => void;
  };
}

interface Window {
  cue?: CueBridge;
}
