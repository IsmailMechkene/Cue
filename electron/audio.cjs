// Mic and voice, run by a hidden renderer (src/windows/audio/AudioWorker.tsx) because
// getUserMedia, AudioWorklet and speechSynthesis only exist in Chromium.
//   main → audio:  audio:command {type: mic-start | mic-stop | speak | speech-cancel}
//   audio → main:  audio:chunk (PCM16 16 kHz mono ArrayBuffer), audio:level (0..1), audio:event
const { EventEmitter } = require('node:events');
const { ipcMain, session } = require('electron');
const { buildWindow } = require('./windows.cjs');
const store = require('./store.cjs');
const { SPEECH_RATES } = require('./constants.cjs');

const events = new EventEmitter();
/** @type {Electron.BrowserWindow | null} */
let win = null;
let ready = false;
/** Commands sent before the renderer said it's ready. */
const queue = [];

function send(cmd) {
  if (win && !win.isDestroyed() && ready) win.webContents.send('audio:command', cmd);
  else queue.push(cmd);
}

function fromAudio(e) {
  return win && !win.isDestroyed() && e.sender === win.webContents;
}

/** Creates the hidden audio window and allows it (and only it) to use the microphone. */
function createAudio() {
  if (win && !win.isDestroyed()) return;
  ready = false;
  win = buildWindow('audio');

  session.defaultSession.setPermissionRequestHandler((wc, permission, callback, details) => {
    if (permission === 'media') {
      const audioOnly = !details.mediaTypes || details.mediaTypes.every((t) => t === 'audio');
      return callback(Boolean(win && wc === win.webContents && audioOnly));
    }
    callback(false);
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission) => permission === 'media' && Boolean(win && wc === win?.webContents));

  win.on('closed', () => {
    win = null;
    ready = false;
  });
  // A crashed audio renderer is rebuilt; the next talk press just works again.
  win.webContents.on('render-process-gone', () => {
    if (win && !win.isDestroyed()) win.destroy();
    win = null;
    setTimeout(createAudio, 500);
  });
}

ipcMain.on('audio:chunk', (e, pcm) => {
  if (fromAudio(e)) events.emit('chunk', pcm);
});
ipcMain.on('audio:level', (e, level) => {
  if (fromAudio(e)) events.emit('level', level);
});
ipcMain.on('audio:event', (e, name, data) => {
  if (!fromAudio(e)) return;
  if (name === 'ready') {
    ready = true;
    for (const cmd of queue.splice(0)) win.webContents.send('audio:command', cmd);
  }
  events.emit(name, data);
});

/**
 * Opens the mic briefly to prove it works (onboarding). Resolves {ok: true} on the first
 * audio chunk, or {ok: false, code} on 'denied' / 'no-device' / 'failed' / 'timeout'.
 * Not used while a question is being recorded.
 */
function testMic(timeoutMs = 4000) {
  return new Promise((resolve) => {
    const done = (result) => {
      clearTimeout(timer);
      offChunk();
      offErr();
      send({ type: 'mic-stop' });
      resolve(result);
    };
    const onChunk = () => done({ ok: true });
    const onErr = (err) => done({ ok: false, code: err?.code ?? 'failed' });
    events.on('chunk', onChunk);
    events.on('mic-error', onErr);
    const offChunk = () => events.off('chunk', onChunk);
    const offErr = () => events.off('mic-error', onErr);
    const timer = setTimeout(() => done({ ok: false, code: 'timeout' }), timeoutMs);
    send({ type: 'mic-start' });
  });
}

module.exports = {
  createAudio,
  testMic,
  startMic: () => send({ type: 'mic-start' }),
  stopMic: () => send({ type: 'mic-stop' }),
  /** Speaks with the voice, speed and language from Settings. */
  speak(text) {
    const s = store.settings.get();
    send({ type: 'speak', text, voice: s.voice, rate: SPEECH_RATES[s.speechRate], lang: s.language });
  },
  cancelSpeech: () => send({ type: 'speech-cancel' }),
  /** chunk | level | mic-error | mic-stopped | speech-end. Returns an unsubscribe function. */
  on(event, fn) {
    events.on(event, fn);
    return () => events.off(event, fn);
  },
};
