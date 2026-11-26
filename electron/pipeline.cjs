// The ask pipeline: talk key → mic → speech-to-text → screen snapshot → AI → point and speak.
// Owns the cursor machine's transitions; the overlays only display what it decides.
//
//   talk_down  stop whatever was running, start the mic and a transcription socket,
//              and take the screen snapshot in parallel (the screen rarely changes mid-sentence)
//   talk_up    stop the mic, wait for the final transcript, then ask()
//   ask(text)  typed questions (main window composer, popover) skip the voice part
//
// Payload shapes: docs/protocol.md.
const { EventEmitter } = require('node:events');
const { screen } = require('electron');
const sidecar = require('./sidecar.cjs');
const api = require('./api.cjs');
const audio = require('./audio.cjs');
const store = require('./store.cjs');
const coords = require('./coords.cjs');
const overlay = require('./overlay.cjs');

// How long an answer stays on screen after Cue stops talking.
const LINGER_MS = { pointing: 6000, speaking: 3000, notFound: 3500 };
// Silence on the talk key shorter than this is treated as an accidental tap.
const MIN_TALK_MS = 250;
// A follow-up within this window continues the same chat (and sends its turns as context).
const CHAT_IDLE_MS = 10 * 60 * 1000;
const MAX_CONTEXT_TURNS = 4;
const SNAPSHOT_TIMEOUT_MS = 4000;

const ERROR_CAPTIONS = {
  offline: "I can't reach Cue's server right now.",
  server_unconfigured: "Cue's server isn't set up yet.",
  rate_limited: 'Too many questions in a row. Try again in a moment.',
  unauthorized: "Cue couldn't sign in to its server.",
  timeout: 'That took too long. Try asking again.',
  denied: 'Cue needs microphone access. Check Windows privacy settings.',
  'no-device': "I can't find a microphone.",
  no_speech: "I didn't catch that.",
};

/**
 * @param {{
 *   cursor: ReturnType<import('./state.cjs')['createCursorMachine']>,
 *   isPaused: () => boolean,
 *   cuePids: () => number[],
 * }} deps
 */
function createPipeline({ cursor, isPaused, cuePids }) {
  const events = new EventEmitter();

  /** Each run gets a token; anything async checks it's still the current run. */
  let run = 0;
  /** @type {AbortController | null} */
  let abort = null;
  let lingerTimer;
  /** @type {Awaited<ReturnType<typeof api.openTranscribe>> | null} */
  let stt = null;
  let sttFailed = null;
  /** Audio captured before the transcription socket exists. */
  let earlyChunks = [];
  /** @type {Promise<any> | null} */
  let pendingSnapshot = null;
  let talkStartedAt = 0;

  /** @type {{ id: string, app: string, turns: import('../src/types').Turn[], lastAt: number, pending?: string }} */
  let chat = newChat();
  /** Last thing Cue pointed at, for "Show me again". */
  let lastPointing = null;

  function newChat() {
    return { id: `c_${Date.now().toString(36)}`, app: '', turns: [], lastAt: 0 };
  }

  function publishChat() {
    events.emit('chat', {
      id: chat.id,
      app: chat.app,
      turns: chat.turns,
      pending: chat.pending,
      canReplay: Boolean(lastPointing),
    });
  }

  function errorCaption(err) {
    return ERROR_CAPTIONS[err?.code] ?? 'Something went wrong. Try again.';
  }

  /** Stops the current run: speech, mic, pending requests, linger timer. */
  function cancel() {
    run++;
    clearTimeout(lingerTimer);
    abort?.abort();
    abort = null;
    stt?.abort();
    stt = null;
    earlyChunks = [];
    audio.stopMic();
    audio.cancelSpeech();
    events.emit('cancel');
  }

  /** Returns to idle after the answer has been on screen for a while. */
  function linger(token, state) {
    clearTimeout(lingerTimer);
    lingerTimer = setTimeout(() => {
      if (token === run && cursor.get().state === state) cursor.to('idle');
    }, LINGER_MS[state] ?? 3000);
  }

  // ------------------------------------------------------------ snapshot

  /**
   * Screenshot + UI elements of the app the user means. Cue's overlays are hidden until the
   * sidecar has grabbed the screen (its `captured` event), so the model never sees Cue itself.
   * @param {{ preferPid?: number }} [opts] during a guide: that app's windows, wherever the pointer is
   */
  async function takeSnapshot({ preferPid } = {}) {
    const p = screen.getCursorScreenPoint();
    const pointer = coords.pointToPhysical(p);
    const s = store.settings.get();
    const params = { pointer, exclude_pids: cuePids(), hide_sensitive: s.hideSensitive, only_app: s.shareOnlyApp !== false };
    if (preferPid) params.prefer_pid = preferPid;
    if (sidecar.status() !== 'ready') return null;
    const restore = await overlay.hideForCapture();
    const off = sidecar.on('captured', restore);
    const safety = setTimeout(restore, 1500);
    try {
      return await sidecar.call('snapshot', params, { timeout: SNAPSHOT_TIMEOUT_MS });
    } catch (err) {
      console.warn('[pipeline] snapshot failed:', err.code ?? err.message);
      return null;
    } finally {
      off();
      clearTimeout(safety);
      restore();
    }
  }

  /**
   * Answer target → rect in screen DIPs, or null.
   * element_id is re-queried through the sidecar so the rect is fresh; the snapshot's rect is
   * the fallback. A bare point becomes a small square around it.
   */
  async function resolveTarget(target, snapshot) {
    if (!target || !snapshot) return null;
    if (target.element_id) {
      const el = snapshot.elements?.find((e) => e.id === target.element_id);
      if (!el) return null;
      const fresh = await sidecar.call('element_rect', { id: el.id }, { timeout: 800 }).catch(() => null);
      return coords.toDip(fresh?.rect ?? el.rect);
    }
    if (typeof target.x === 'number' && typeof target.y === 'number') {
      return coords.toDip(coords.imagePointToPhysical({ x: target.x, y: target.y }, snapshot));
    }
    return null;
  }

  // ------------------------------------------------------------ talk key

  async function talkDown() {
    if (isPaused()) return;
    cancel();
    const token = run;
    talkStartedAt = Date.now();
    sttFailed = null;
    cursor.to('listening');
    audio.startMic();
    pendingSnapshot = takeSnapshot();
    try {
      const session = await api.openTranscribe({
        language: store.settings.get().language,
        onPartial: (text) => {
          if (token === run && cursor.get().state === 'listening') cursor.patch({ transcript: text });
        },
      });
      if (token !== run) return session.abort();
      stt = session;
      for (const c of earlyChunks.splice(0)) stt.send(c);
    } catch (err) {
      if (token === run) sttFailed = err;
    }
  }

  async function talkUp() {
    const snap = cursor.get();
    if (snap.state !== 'listening') return;
    const token = run;
    audio.stopMic();
    if (Date.now() - talkStartedAt < MIN_TALK_MS) {
      cancel();
      cursor.to('idle');
      return;
    }
    cursor.to('thinking', { transcript: snap.transcript });
    let question = '';
    try {
      if (sttFailed) throw sttFailed;
      if (!stt) throw Object.assign(new Error('no transcription session'), { code: 'offline' });
      question = (await stt.finish()).trim();
      stt = null;
    } catch (err) {
      if (token !== run) return;
      return fail(token, err);
    }
    if (token !== run) return;
    if (!question) return fail(token, { code: 'no_speech' });
    await answer(token, question, pendingSnapshot);
  }

  audio.on('chunk', (pcm) => {
    if (cursor.get().state !== 'listening') return;
    if (stt) stt.send(pcm);
    else earlyChunks.push(pcm);
  });
  audio.on('level', (level) => {
    if (cursor.get().state === 'listening') events.emit('level', level);
  });
  audio.on('mic-error', (err) => {
    if (cursor.get().state === 'listening') fail(run, err);
  });

  // ------------------------------------------------------------ asking

  /** Typed question from the composer or the popover. */
  async function ask(question) {
    question = String(question ?? '').trim();
    if (!question || isPaused()) return;
    cancel();
    const token = run;
    cursor.to('thinking', { transcript: question });
    await answer(token, question, takeSnapshot());
  }

  function fail(token, err) {
    if (token !== run) return;
    if (err?.code && !ERROR_CAPTIONS[err.code]) console.warn('[pipeline]', err.code, err.message);
    chat.pending = undefined;
    publishChat();
    // notFound is reached through thinking (from idle or listening).
    if (!cursor.can('notFound')) cursor.to('thinking');
    cursor.to('notFound', { caption: errorCaption(err) });
    linger(token, 'notFound');
  }

  async function answer(token, question, snapshotPromise) {
    if (Date.now() - chat.lastAt > CHAT_IDLE_MS && chat.turns.length) chat = newChat();
    chat.pending = question;
    publishChat();

    const snapshot = await snapshotPromise;
    if (token !== run) return;
    if (snapshot?.app_name) {
      cursor.patch({ app: snapshot.app_name });
      // Changing app starts a new chat: earlier turns are about a different screen.
      if (chat.app && chat.app !== snapshot.app_name && chat.turns.length) {
        chat = { ...newChat(), pending: question };
      }
      chat.app = snapshot.app_name;
    }

    abort = new AbortController();
    let result;
    try {
      result = await api.ask(
        { question, snapshot, turns: chat.turns.slice(-MAX_CONTEXT_TURNS) },
        {
          signal: abort.signal,
          onSay: (text) => {
            if (token !== run || !text) return;
            if (cursor.get().state === 'thinking') cursor.to('speaking', { caption: text });
            else cursor.patch({ caption: text });
          },
        },
      );
    } catch (err) {
      if (token !== run || err.name === 'AbortError') return;
      return fail(token, err.name === 'TimeoutError' ? { code: 'timeout' } : err);
    }
    if (token !== run) return;
    abort = null;

    const say = String(result?.say ?? '').trim();
    chat.turns = [...chat.turns, { question, answer: say }];
    chat.lastAt = Date.now();
    chat.pending = undefined;
    store.history.add({ question, answer: say, app: chat.app, chatId: chat.id });

    const steps = Array.isArray(result?.steps) ? result.steps : [];
    if (steps.length > 1) {
      lastPointing = null;
      publishChat();
      events.emit('guide', { question, app: chat.app, steps, snapshot });
      return;
    }

    const rect = await resolveTarget(result?.target ?? steps[0]?.target, snapshot);
    if (token !== run) return;
    if (rect) {
      lastPointing = { caption: say, target: rect };
      cursor.to('pointing', { caption: say, target: rect });
      audio.speak(say);
      waitForSpeech(token, 'pointing');
    } else if (say && isInformational(result)) {
      lastPointing = null;
      if (cursor.get().state !== 'speaking') cursor.to('speaking', { caption: say });
      else cursor.patch({ caption: say });
      audio.speak(say);
      waitForSpeech(token, 'speaking');
    } else {
      lastPointing = null;
      cursor.to('notFound', { caption: say || "I can't see that here" });
      audio.speak(say || "I can't see that here");
      waitForSpeech(token, 'notFound');
    }
    publishChat();
  }

  /**
   * A null target is either "can't find it" or a plain answer that needs no pointing.
   * The server marks the second with `kind: "info"` (optional field, see docs/protocol.md).
   */
  function isInformational(result) {
    return result?.kind === 'info';
  }

  function waitForSpeech(token, state) {
    const off = audio.on('speech-end', () => {
      off();
      if (token === run) linger(token, state);
    });
    // Captions-only users and failed voices still clear after a while.
    setTimeout(() => {
      off();
      if (token === run && cursor.get().state === state) linger(token, state);
    }, 15000);
  }

  // ------------------------------------------------------------ chat controls

  return {
    talkDown,
    talkUp,
    ask,
    cancel() {
      cancel();
      if (cursor.get().state !== 'idle') cursor.reset();
    },
    /** Starts a fresh chat (main window "New chat"). */
    newChat() {
      chat = newChat();
      lastPointing = null;
      publishChat();
    },
    /** Continues a past chat from history, so follow-ups get its context. */
    openChat(chatId) {
      const entries = store.history
        .list()
        .filter((h) => h.chatId === chatId)
        .reverse();
      if (!entries.length) return;
      chat = {
        id: chatId,
        app: entries[0].app,
        turns: entries.map((h) => ({ question: h.question, answer: h.answer })),
        lastAt: Date.now(),
      };
      lastPointing = null;
      publishChat();
    },
    getChat: () => ({ id: chat.id, app: chat.app, turns: chat.turns, pending: chat.pending, canReplay: Boolean(lastPointing) }),
    /** "Show me again": points at the last target without asking again. */
    replay() {
      if (!lastPointing || isPaused()) return;
      cancel();
      const token = run;
      cursor.to('pointing', lastPointing);
      audio.speak(lastPointing.caption);
      waitForSpeech(token, 'pointing');
    },
    /** For guide.cjs: same snapshot and targeting as single answers. */
    takeSnapshot,
    resolveTarget,
    currentRun: () => run,
    /** chat | level | guide | cancel. Returns an unsubscribe function. */
    on(event, fn) {
      events.on(event, fn);
      return () => events.off(event, fn);
    },
  };
}

module.exports = { createPipeline, ERROR_CAPTIONS };
