/** API exposed by electron/preload.cjs. Undefined when the UI runs in a plain browser. */
interface CueBridge {
  window: {
    minimize: () => void;
    toggleMaximize: () => void;
    close: () => void;
    onMaximizedChange: (callback: (maximized: boolean) => void) => () => void;
  };
}

interface Window {
  cue?: CueBridge;
}
