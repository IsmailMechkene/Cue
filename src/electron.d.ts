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
  updates: {
    status: () => Promise<import('./types').UpdateStatus>;
    onChange: (callback: (status: import('./types').UpdateStatus) => void) => () => void;
    check: () => void;
    install: () => void;
  };
  settings: {
    get: () => Promise<import('./types').Settings>;
    set: (patch: Partial<import('./types').Settings>) => Promise<import('./types').Settings>;
    onChange: (callback: (settings: import('./types').Settings) => void) => () => void;
    /** Says a sample sentence in `voice` ('' = the language's default). */
    previewVoice: (voice: string) => void;
    /** Natural voices from the server, default first; empty when it can't speak. */
    voices: () => Promise<import('./types').NaturalVoices>;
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
    getInit: () => Promise<{ displayId: number; bounds: import('./types').Rect } | null>;
    onCapture: (callback: (hidden: boolean) => void) => () => void;
    captureReady: () => void;
    onPointer: (callback: (point: { x: number; y: number } | null) => void) => () => void;
    /** The island is about to open on hover: fill a ring over `ms` (0 = stop). */
    onDwell: (callback: (ms: number) => void) => () => void;
    setHitRect: (rect: import('./types').Rect | null) => void;
    onMorph: (callback: (msg: import('./types').MorphMessage) => void) => () => void;
    morphEvent: (id: number, kind: 'ready' | 'done') => void;
  };
  guide: {
    action: (kind: 'next' | 'stop' | 'confirm') => void;
  };
  chat: {
    get: () => Promise<import('./types').ChatThread>;
    onChange: (callback: (chat: import('./types').ChatThread) => void) => () => void;
    ask: (question: string) => void;
    talk: () => void;
    newChat: () => void;
    open: (chatId: string) => void;
    replay: () => void;
  };
  audio: {
    onCommand: (
      callback: (
        cmd:
          | { type: 'mic-start' }
          | { type: 'mic-stop' }
          | { type: 'speak'; text: string; voice: string; rate: number; lang: string }
          | { type: 'pcm-start'; sampleRate: number }
          | { type: 'pcm-chunk'; data: Uint8Array }
          | { type: 'pcm-end' }
          | { type: 'speech-cancel' }
          | { type: 'sfx'; name: 'island-open' },
      ) => void,
    ) => () => void;
    chunk: (pcm: ArrayBuffer) => void;
    level: (level: number) => void;
    event: (name: 'ready' | 'mic-error' | 'mic-stopped' | 'speech-end' | 'voice-level', data?: unknown) => void;
  };
  onboarding: {
    testMic: () => Promise<{ ok: true } | { ok: false; code: 'denied' | 'no-device' | 'failed' | 'timeout' }>;
    openMicSettings: () => void;
    done: () => void;
    narrate: (text: string) => void;
    hush: () => void;
  };
  island: {
    getModel: () => Promise<import('./types').IslandModel>;
    onModel: (callback: (model: import('./types').IslandModel) => void) => () => void;
    onPeek: (callback: (peeking: boolean) => void) => () => void;
    onSuppressed: (callback: (hidden: boolean) => void) => () => void;
    onPrompt: (callback: () => void) => () => void;
    setRects: (rects: import('./types').IslandRects) => void;
    pin: () => void;
    dismiss: () => void;
    painted: () => void;
  };
}

interface Window {
  cue?: CueBridge;
}
