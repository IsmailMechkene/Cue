// The talk key. The sidecar's low-level hook sees Right Ctrl on its own (globalShortcut can't)
// and sends talk_down / talk_up; in Tap mode it sends them on alternate taps.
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
 * }} deps
 */
function setupHotkey({ pipeline, cursor, isPaused }) {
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
