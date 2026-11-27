// Cue's shortcuts, all from the sidecar's low-level keyboard hook (globalShortcut can't see a key
// being held, nor Right Ctrl on its own):
//   talk key (default: hold Ctrl + Alt)  talk_down / talk_up, talk_cancel when it was another shortcut
//   hold Ctrl + Win                      dictate_down / dictate_up / dictate_cancel: typed where the text cursor is
//   press Ctrl twice                     prompt: the island's Ask box
// Until the sidecar runs, Ctrl+Shift+Space works as a tap-to-talk fallback so the rest of the
// pipeline can be used and tested.
const { globalShortcut } = require('electron');
const sidecar = require('./sidecar.cjs');
const store = require('./store.cjs');

const FALLBACK_ACCELERATOR = 'Control+Shift+Space';

/**
 * @param {{
 *   pipeline: ReturnType<import('./pipeline.cjs')['createPipeline']>,
 *   cursor: ReturnType<import('./state.cjs')['createCursorMachine']>,
 *   isPaused: () => boolean,
 *   openPrompt: () => void,
 * }} deps
 */
function setupHotkey({ pipeline, cursor, isPaused, openPrompt }) {
  let fallbackOn = false;

  function pushSettings() {
    const s = store.settings.get();
    sidecar.notify('set_hotkey', { key: s.talkKey, mode: s.talkMode });
    sidecar.notify('set_paused', { paused: isPaused() });
  }

  function setFallback(on) {
    if (on === fallbackOn) return;
    fallbackOn = on;
    if (on) {
      const ok = globalShortcut.register(FALLBACK_ACCELERATOR, () => {
        if (cursor.get().state === 'listening') pipeline.talkUp();
        else pipeline.talkDown();
      });
      if (ok) console.log(`[hotkey] sidecar unavailable: ${FALLBACK_ACCELERATOR} toggles talking`);
    } else {
      globalShortcut.unregister(FALLBACK_ACCELERATOR);
    }
  }

  sidecar.on('talk_down', () => pipeline.talkDown());
  sidecar.on('talk_up', () => pipeline.talkUp());
  sidecar.on('talk_cancel', () => pipeline.cancelTalk());
  sidecar.on('dictate_down', () => pipeline.dictateDown());
  sidecar.on('dictate_up', () => pipeline.dictateUp());
  sidecar.on('dictate_cancel', () => pipeline.cancelDictation());
  sidecar.on('prompt', () => openPrompt());
  sidecar.on('status', (status) => {
    if (status === 'ready') pushSettings();
    setFallback(status === 'unavailable');
  });
  store.settings.onChange((_s, changed) => {
    if ('talkKey' in changed || 'talkMode' in changed) pushSettings();
  });

  if (sidecar.status() === 'unavailable') setFallback(true);

  return {
    /** Called by main when Pause changes. */
    setPaused(paused) {
      sidecar.notify('set_paused', { paused });
    },
    dispose() {
      setFallback(false);
    },
  };
}

module.exports = { setupHotkey };
