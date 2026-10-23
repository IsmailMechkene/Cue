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
