export type PageId = 'chat' | 'history' | 'guides' | 'settings';

export interface NavItem { id: PageId; label: string; icon: string; }

export interface ChatSummary { id: string; title: string; app: string; }

export interface Message {
  id: string;
  from: 'me' | 'cue';
  text: string;
  /** Optional action chip under a Cue reply, e.g. "Show me again". */
  action?: string;
}

export interface HistoryItem { question: string; app: string; time: string; }
export interface HistoryGroup { day: string; items: HistoryItem[]; }

export interface SavedGuide {
  id: string;
  title: string;
  app: string;
  /** What Cue says at each step, in order. */
  steps: string[];
  lastRun: string;
}

export interface GuideStep {
  /** Index into the demo toolbar that the step points at. */
  toolIndex: number;
  text: string;
}

// ---------------------------------------------------------------- IPC payloads
// Shared by electron/*.cjs (via JSDoc imports) and the renderer.

export type TalkKey = 'RightCtrl' | 'RightAlt' | 'CapsLock' | 'F8';

/** Everything on the Settings page, persisted in userData/settings.json (electron/store.cjs). */
export interface Settings {
  talkKey: TalkKey;
  talkMode: 'hold' | 'tap';
  /** speechSynthesis voice name; '' picks the default voice for `language`. */
  voice: string;
  speechRate: 'slower' | 'normal' | 'faster';
  /** BCP 47 tag, used for speech-to-text and for picking a voice. */
  language: string;
  cursorSize: 'small' | 'medium' | 'large';
  cursorPosition: 'beside' | 'below' | 'above';
  theme: 'system' | 'light' | 'dark';
  reduceMotion: boolean;
  captions: boolean;
  openAtLogin: boolean;
  keepHistory: boolean;
  hideSensitive: boolean;
  shareUsage: boolean;
}

/** One answered question, newest first in userData/history.json. */
export interface HistoryEntry {
  id: string;
  /** Epoch ms. */
  at: number;
  question: string;
  answer: string;
  app: string;
}
