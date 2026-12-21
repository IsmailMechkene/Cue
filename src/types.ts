export type PageId = 'chat' | 'history' | 'settings';

export interface NavItem { id: PageId; label: string; icon: string; }

export interface ChatSummary { id: string; title: string; app: string; /** shortTime of its latest question. */ time?: string; }

export interface Message {
  id: string;
  from: 'me' | 'cue';
  text: string;
  /** Optional action chip under a Cue reply, e.g. "Show me again". */
  action?: string;
}

export interface HistoryItem { question: string; app: string; time: string; /** Cue's answer, previewed under the question. */ answer?: string; }
export interface HistoryGroup { day: string; items: HistoryItem[]; }

export interface GuideStep {
  /** Index into the demo toolbar that the step points at. */
  toolIndex: number;
  text: string;
}

// ---------------------------------------------------------------- IPC payloads
// Shared by electron/*.cjs (via JSDoc imports) and the renderer.

/** CtrlAlt: both held together (either side). The others are one key on its own. */
export type TalkKey = 'CtrlAlt' | 'RightCtrl' | 'RightAlt' | 'CapsLock' | 'F8';

/** A natural voice the server speaks with (GET /v1/voices, ElevenLabs). */
export interface NaturalVoice {
  id: string;
  name: string;
  /** A few words on how it sounds, shown in the picker. */
  tone: string;
}

export interface NaturalVoices {
  /** Default first. Empty when the server is off or has no text-to-speech key. */
  voices: NaturalVoice[];
  default: string;
}

/** Everything on the Settings page, persisted in userData/settings.json (electron/store.cjs). */
export interface Settings {
  talkKey: TalkKey;
  talkMode: 'hold' | 'tap';
  /** A natural voice id (ElevenLabs) or a Windows voice name; '' picks the default voice. */
  voice: string;
  speechRate: 'slower' | 'normal' | 'faster';
  /** BCP 47 tag, used for speech-to-text and for picking a voice. */
  language: string;
  cursorSize: 'small' | 'medium' | 'large';
  cursorPosition: 'beside' | 'below' | 'above';
  theme: 'system' | 'light' | 'dark';
  reduceMotion: boolean;
  captions: boolean;
  /** After an answer, show Show me again, Clear and follow-up questions under the island. */
  suggestions: boolean;
  openAtLogin: boolean;
  keepHistory: boolean;
  hideSensitive: boolean;
  /** Screenshots show only the app being asked about (and the taskbar); the rest is greyed out. */
  shareOnlyApp: boolean;
  shareUsage: boolean;
}

/** Auto-update state (electron/updater.cjs). 'unsupported' in dev builds. */
export interface UpdateStatus {
  state: 'unsupported' | 'idle' | 'checking' | 'none' | 'downloading' | 'ready' | 'error';
  version?: string;
  percent?: number;
  /** Epoch ms of the last finished check. */
  checkedAt?: number;
}

/** One answered question, newest first in userData/history.json. */
export interface HistoryEntry {
  id: string;
  /** Epoch ms. */
  at: number;
  question: string;
  answer: string;
  app: string;
  /** Entries with the same chatId form one chat (follow-ups). */
  chatId: string;
}

/** Rectangle in screen DIPs (Electron coordinates), unless a field says otherwise. */
export interface Rect { x: number; y: number; width: number; height: number; }

/** How the morphing shape looks at each end (electron/morph.cjs). */
export type MorphLook = 'window' | 'panel' | 'notch';

/** One step of a main window ⇄ island morph, sent to the overlay that draws it. */
export type MorphMessage =
  | { id: number; phase: 'start'; from: Rect; to: Rect; fromRadius: number; toRadius: number; fromLook: MorphLook; toLook: MorphLook; ms: number; image?: string }
  | { id: number; phase: 'go' }
  | { id: number; phase: 'clear' };

/** States of the real cursor (electron/state.cjs). */
/** dictating: Ctrl + Win held; what you say is typed where the text cursor is, nothing is asked. */
export type CursorState = 'idle' | 'listening' | 'dictating' | 'thinking' | 'speaking' | 'pointing' | 'notFound' | 'guide';

/** What the main process broadcasts on `cursor:state`. Only the fields for `state` are set. */
export interface CursorSnapshot {
  state: CursorState;
  /** Increments on every change, so renderers can drop stale messages. */
  seq: number;
  /** listening / dictating: speech-to-text so far. thinking: the question being answered. */
  transcript?: string;
  /** speaking / pointing / notFound / guide: what Cue says (streams in). */
  caption?: string;
  /** pointing / guide: the control to point at, in screen DIPs. */
  target?: Rect;
  /** thinking: foreground app, for the "Looking at …" chip. */
  app?: string;
  /** guide: 0-based step index and step count. */
  step?: { index: number; total: number };
  /** guide: the current step deletes, sends or pays, so ConfirmBanner shows first. */
  irreversible?: boolean;
  /** guide: where the bubble stays (screen DIPs) while the step has no target. Never follows the pointer. */
  park?: { x: number; y: number };
  /** guide: a second line under the step ("I can't see it yet…", "Re-planning from here…"). */
  hint?: string;
  /** guide: Cue is looking at the screen for this step. */
  checking?: boolean;
}

// ---------------------------------------------------------------- server payloads
// Mirror server/app/ai/schema.py; that file is the source of truth.

/** Either a UIA element id from the snapshot, or a point in screenshot pixels. */
export interface AnswerTarget { element_id?: string; x?: number; y?: number; }
export interface AnswerStep { say: string; target: AnswerTarget | null; irreversible?: boolean; }
export interface Answer {
  say: string;
  target: AnswerTarget | null;
  irreversible: boolean;
  steps: AnswerStep[];
  kind?: 'point' | 'info';
  /** Guide re-targeting replies only (docs/03-contracts/protocol.md). */
  guide_status?: 'ready' | 'done' | 'off_track';
  /** Up to three short questions the user might ask next. */
  follow_ups?: string[];
}

/** One past exchange sent with follow-up questions. */
export interface Turn { question: string; answer: string; }

/** The chat the main window shows (electron/pipeline.cjs broadcasts it on `chat:changed`). */
export interface ChatThread {
  id: string;
  app: string;
  turns: Turn[];
  /** A question still being answered: shown with the thinking row. */
  pending?: string;
  /** The last answer pointed at something, so "Show me again" can replay it. */
  canReplay?: boolean;
  /** Questions the last answer suggests asking next (chips under the island). */
  suggestions?: string[];
}

// ---------------------------------------------------------------- island
// electron/island.cjs + islandModel.cjs ⇄ src/windows/island.

/** Whether the island's panel is showing, and whether it is pinned (focusable, ignores hover-out). */
export interface IslandModel { open: boolean; pinned: boolean; }

/** What the island page reports, in window-local DIPs. */
export interface IslandRects {
  /** Resting the pointer here opens the panel; leaving it closes an unpinned panel. */
  hover: Rect | null;
  /** These take clicks; everywhere else the window is click-through. */
  hit: Rect[];
}
