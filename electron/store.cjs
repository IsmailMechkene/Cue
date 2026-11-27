// Persistent state in app.getPath('userData'):
//   settings.json  user preferences (Settings page), with defaults filled in
//   state.json     app bookkeeping (first run done, device token)
//   history.json   questions and answers, written only while Keep history is on
//   guides.json    finished multi-step guides (Guides page)
// Writes are atomic (temp file + rename) and debounced, so a crash never leaves half a file.
const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');

/** @typedef {import('../src/types').Settings} Settings */

/** @type {Settings} */
const DEFAULT_SETTINGS = {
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
  openAtLogin: true,
  keepHistory: true,
  hideSensitive: true,
  shareOnlyApp: true,
  shareUsage: false,
};

// Allowed values per key; anything else from the renderer is rejected.
const ENUMS = {
  talkKey: ['CtrlAlt', 'RightCtrl', 'RightAlt', 'CapsLock', 'F8'],
  talkMode: ['hold', 'tap'],
  speechRate: ['slower', 'normal', 'faster'],
  cursorSize: ['small', 'medium', 'large'],
  cursorPosition: ['beside', 'below', 'above'],
  theme: ['system', 'light', 'dark'],
};

const HISTORY_LIMIT = 500;
const WRITE_DELAY_MS = 150;

function dir() {
  return app.getPath('userData');
}

function readJson(name, fallback) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir(), name), 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonNow(name, value) {
  const file = path.join(dir(), name);
  const tmp = `${file}.${process.pid}.tmp`;
  fs.mkdirSync(dir(), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

const pending = new Map();
function writeJson(name, value) {
  clearTimeout(pending.get(name)?.timer);
  const timer = setTimeout(() => {
    pending.delete(name);
    writeJsonNow(name, value);
  }, WRITE_DELAY_MS);
  pending.set(name, { timer, value });
}

/** Writes anything still waiting on its debounce. Called on quit. */
function flush() {
  for (const [name, { timer, value }] of pending) {
    clearTimeout(timer);
    writeJsonNow(name, value);
  }
  pending.clear();
}

function isValid(key, value) {
  if (!(key in DEFAULT_SETTINGS)) return false;
  if (ENUMS[key]) return ENUMS[key].includes(value);
  return typeof value === typeof DEFAULT_SETTINGS[key];
}

// ---------------------------------------------------------------- settings

/** @type {Settings} */
let settings;
const listeners = new Set();

function loadSettings() {
  const saved = readJson('settings.json', {});
  settings = { ...DEFAULT_SETTINGS };
  for (const [k, v] of Object.entries(saved)) if (isValid(k, v)) settings[k] = v;
  return settings;
}

const settingsStore = {
  /** @returns {Settings} */
  get: () => settings ?? loadSettings(),
  /**
   * Merges a partial update. Invalid keys or values are dropped.
   * @param {Partial<Settings>} patch
   * @returns {Settings}
   */
  set(patch) {
    const current = settingsStore.get();
    /** @type {Partial<Settings>} */
    const changed = {};
    for (const [k, v] of Object.entries(patch ?? {})) {
      if (isValid(k, v) && current[k] !== v) changed[k] = v;
    }
    if (!Object.keys(changed).length) return current;
    settings = { ...current, ...changed };
    writeJson('settings.json', settings);
    for (const fn of listeners) fn(settings, changed);
    return settings;
  },
  /** @param {(s: Settings, changed: Partial<Settings>) => void} fn */
  onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  defaults: DEFAULT_SETTINGS,
};

// ---------------------------------------------------------------- app state

let appState;
const stateStore = {
  get(key) {
    appState ??= readJson('state.json', {});
    return appState[key];
  },
  set(key, value) {
    appState ??= readJson('state.json', {});
    appState[key] = value;
    writeJson('state.json', appState);
  },
};

// ---------------------------------------------------------------- history

/** @typedef {import('../src/types').HistoryEntry} HistoryEntry */

/** @type {HistoryEntry[] | undefined} */
let history;
const historyListeners = new Set();

function loadHistory() {
  history ??= readJson('history.json', []);
  return history;
}

function emitHistory() {
  for (const fn of historyListeners) fn(history);
}

const historyStore = {
  /** Newest first. */
  list: () => loadHistory(),
  /**
   * Adds an entry unless Keep history is off.
   * @param {Omit<HistoryEntry, 'id' | 'at'>} entry
   */
  add(entry) {
    if (!settingsStore.get().keepHistory) return null;
    /** @type {HistoryEntry} */
    const item = { id: `h_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: Date.now(), ...entry };
    history = [item, ...loadHistory()].slice(0, HISTORY_LIMIT);
    writeJson('history.json', history);
    emitHistory();
    return item;
  },
  clear() {
    history = [];
    writeJson('history.json', history);
    emitHistory();
  },
  onChange(fn) {
    historyListeners.add(fn);
    return () => historyListeners.delete(fn);
  },
};

// ---------------------------------------------------------------- guides

/** @typedef {import('../src/types').StoredGuide} StoredGuide */

/** @type {StoredGuide[] | undefined} */
let guides;
const guideListeners = new Set();

const guideStore = {
  /** Most recently run first. */
  list: () => (guides ??= readJson('guides.json', [])),
  /** Adds a guide, or bumps lastRun on one with the same title and app. */
  save({ title, app: appName, steps }) {
    const list = guideStore.list();
    const existing = list.find((g) => g.title === title && g.app === appName);
    const item = existing
      ? { ...existing, steps, lastRun: Date.now() }
      : { id: `g_${Date.now().toString(36)}`, title, app: appName, steps, lastRun: Date.now() };
    guides = [item, ...list.filter((g) => g !== existing)];
    writeJson('guides.json', guides);
    for (const fn of guideListeners) fn(guides);
    return item;
  },
  get: (id) => guideStore.list().find((g) => g.id === id),
  remove(id) {
    guides = guideStore.list().filter((g) => g.id !== id);
    writeJson('guides.json', guides);
    for (const fn of guideListeners) fn(guides);
  },
  onChange(fn) {
    guideListeners.add(fn);
    return () => guideListeners.delete(fn);
  },
};

module.exports = { settings: settingsStore, state: stateStore, history: historyStore, guides: guideStore, flush };
