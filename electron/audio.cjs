// Mic and voice, run by a hidden renderer (src/windows/audio/AudioWorker.tsx) because
// getUserMedia, AudioWorklet and speechSynthesis only exist in Chromium.
//   main → audio:  audio:command {type: mic-start | mic-stop | speak | speech-cancel | sfx}
//   audio → main:  audio:chunk (PCM16 16 kHz mono ArrayBuffer), audio:level (0..1), audio:event
const { EventEmitter } = require('node:events');
const { ipcMain, session } = require('electron');
const { buildWindow } = require('./windows.cjs');
const store = require('./store.cjs');
const { SPEECH_RATES } = require('./constants.cjs');
const api = require('./api.cjs');

/** After the server says it can't speak (no key, offline), use Windows voices for this long. */
const NATURAL_RETRY_MS = 60_000;
const PREVIEW_TEXT = {
  en: "Hi, I'm Cue. Ask me how to do anything, and I'll point at it.",
  fr: 'Bonjour, je suis Cue. Demandez-moi comment faire, je vous montre où cliquer.',
  de: 'Hallo, ich bin Cue. Frag mich, wie etwas geht, und ich zeige dir, wo du klickst.',
  es: 'Hola, soy Cue. Pregúntame cómo hacer algo y te señalo dónde hacer clic.',
  ar: 'مرحبا، أنا كيو. اسألني كيف تفعل أي شيء وسأشير إليه.',
};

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

// ---------------------------------------------------------------- speech

/** Bumped by every speak / cancel; a stale stream stops sending. */
let speechRun = 0;
/** @type {AbortController | null} */
let speechAbort = null;
let naturalOffUntil = 0;

/**
 * A Windows voice name rather than a natural voice: an ElevenLabs id (20 letters and digits), or
 * an old Deepgram `aura-` id from earlier settings, which the server swaps for its default voice.
 */
const isWindowsVoice = (voice) => Boolean(voice) && !/^[A-Za-z0-9]{20}$/.test(voice) && !voice.startsWith('aura-');

/** Stops whatever is being said, and any stream still arriving. */
function cancelSpeech() {
  speechRun++;
  speechAbort?.abort();
  speechAbort = null;
  send({ type: 'speech-cancel' });
}

/**
 * Says `text` with the voice, speed and language from Settings (`voice` overrides the saved one).
 * `tryNatural` asks the server for the natural voice even inside the Windows-voice minute after a
 * failure (first-run narration: Cue's first words should be in the voice the user picked).
 * Ends with an audio 'speech-end' event either way.
 */
function speak(text, { voice, tryNatural = false } = {}) {
  cancelSpeech();
  if (!text) return;
  const s = store.settings.get();
  const chosen = voice ?? s.voice;
  const rate = SPEECH_RATES[s.speechRate];
  const windows = () => send({ type: 'speak', text, voice: isWindowsVoice(chosen) ? chosen : '', rate, lang: s.language });
  if (isWindowsVoice(chosen) || (!tryNatural && Date.now() < naturalOffUntil)) return windows();

  const run = speechRun;
  const abort = new AbortController();
  speechAbort = abort;
  let started = false;
  api
    .speak(
      { text, voice: chosen, language: s.language, speed: rate },
      {
        signal: abort.signal,
        onStart: (sampleRate) => {
          if (run !== speechRun) return;
          started = true;
          send({ type: 'pcm-start', sampleRate });
        },
        onChunk: (pcm) => {
          if (run === speechRun) send({ type: 'pcm-chunk', data: pcm });
        },
      },
    )
    .then(() => {
      if (run === speechRun) send({ type: 'pcm-end' });
    })
    .catch((err) => {
      if (run !== speechRun || err?.name === 'AbortError') return;
      if (started) return send({ type: 'pcm-end' }); // keep what arrived
      // No natural voice for this language (404) is permanent; offline or no key may pass.
      if (err?.status !== 404) naturalOffUntil = Date.now() + NATURAL_RETRY_MS;
      windows();
    })
    .finally(() => {
      if (speechAbort === abort) speechAbort = null;
    });
}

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
  speak,
  cancelSpeech,
  /** A short interface sound, synthesised in the audio window (src/windows/audio/sfx.ts). */
  sfx: (name) => send({ type: 'sfx', name }),
  /** Settings → Voice preview: a sample sentence in `voice` ('' = the default). */
  preview(voice) {
    const lang = store.settings.get().language;
    speak(PREVIEW_TEXT[lang.split('-')[0]] ?? PREVIEW_TEXT.en, { voice });
  },
  /** chunk | level | mic-error | mic-stopped | speech-end. Returns an unsubscribe function. */
  on(event, fn) {
    events.on(event, fn);
    return () => events.off(event, fn);
  },
};
