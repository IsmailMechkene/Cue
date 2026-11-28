import type { Settings, TalkKey } from '../types';

/**
 * Same values as DEFAULT_SETTINGS in electron/store.cjs (the main process can't import TS).
 * Used when the UI runs in a plain browser (gallery) and before the first IPC reply.
 */
export const DEFAULT_SETTINGS: Settings = {
  talkKey: 'CtrlAlt',
  talkMode: 'hold',
  voice: '',
  speechRate: 'normal',
  language: 'en-GB',
  cursorSize: 'medium',
  cursorPosition: 'beside',
  theme: 'system',
  reduceMotion: false,
  captions: true,
  suggestions: true,
  openAtLogin: true,
  keepHistory: true,
  hideSensitive: true,
  shareOnlyApp: true,
  shareUsage: false,
};

/** The talk shortcut as separate keys (ShortcutKeys). */
export function talkKeys(key: TalkKey): string[] {
  return key === 'CtrlAlt' ? ['Ctrl', 'Alt'] : [TALK_KEY_LABELS[key]];
}

export const TALK_KEY_LABELS: Record<TalkKey, string> = {
  CtrlAlt: 'Ctrl + Alt',
  RightCtrl: 'Right Ctrl',
  RightAlt: 'Right Alt',
  CapsLock: 'Caps Lock',
  F8: 'F8',
};

/** speechSynthesis rate per Speaking speed option. */
export const SPEECH_RATES: Record<Settings['speechRate'], number> = { slower: 0.85, normal: 1, faster: 1.2 };

export const LANGUAGES = [
  { value: 'en-GB', label: 'English (UK)' },
  { value: 'en-US', label: 'English (US)' },
  { value: 'fr-FR', label: 'Français' },
  { value: 'de-DE', label: 'Deutsch' },
  { value: 'es-ES', label: 'Español' },
  { value: 'ar', label: 'العربية' },
];

export const CURSOR_POSITIONS: { value: Settings['cursorPosition']; label: string }[] = [
  { value: 'beside', label: 'Beside pointer' },
  { value: 'below', label: 'Below pointer' },
  { value: 'above', label: 'Above pointer' },
];
