// Client for the cloud proxy (server/, see docs/03-contracts/protocol.md).
//   POST /v1/device      → {token}                       once per install, kept in state.json
//   POST /v1/ask         → text/event-stream: `say` {text} chunks, then `answer` Answer
//   GET  /v1/voices      → {voices: [{id, name, tone}], default}   natural voices on offer
//   POST /v1/speak       → raw PCM16 24 kHz mono, streamed
//   WS   /v1/transcribe  → JSON {type:"start", language}, binary PCM16 16 kHz mono, {type:"stop"};
//                          server sends {partial} / {final} / {error}
// The server URL is CUE_SERVER_URL, or http://127.0.0.1:8000 in dev. Nothing here logs bodies.
const { app } = require('electron');
const os = require('node:os');
const store = require('./store.cjs');
const { readSse } = require('./sse.cjs');

const DEV_URL = 'http://127.0.0.1:8000';
// Set when there is a deployed server. Until then a packaged build needs CUE_SERVER_URL.
const PROD_URL = '';
const ASK_TIMEOUT_MS = 20000;

function baseUrl() {
  const url = process.env.CUE_SERVER_URL || (app.isPackaged ? PROD_URL : DEV_URL);
  return url.replace(/\/+$/, '');
}

class ApiError extends Error {
  /** @param {string} code @param {string} message @param {object} [extra] */
  constructor(code, message, extra = {}) {
    super(message);
    this.code = code;
    Object.assign(this, extra);
  }
}

async function errorFrom(res) {
  let detail = '';
  try {
    const body = await res.json();
    detail = body?.detail?.message ?? body?.detail ?? body?.error ?? '';
  } catch {
    /* not JSON */
  }
  if (res.status === 401) return new ApiError('unauthorized', 'device token rejected');
  if (res.status === 429) {
    return new ApiError('rate_limited', 'too many requests', { retryAfter: Number(res.headers.get('retry-after')) || 10 });
  }
  return new ApiError('http_error', `HTTP ${res.status}${detail ? `: ${detail}` : ''}`, { status: res.status });
}

// ---------------------------------------------------------------- device token

let registering = null;

/** Returns the device token, registering this install on first use. */
async function deviceToken({ refresh = false } = {}) {
  if (!refresh) {
    const saved = store.state.get('deviceToken');
    if (saved) return saved;
  }
  registering ??= (async () => {
    const url = baseUrl();
    if (!url) throw new ApiError('server_unconfigured', 'no server URL (set CUE_SERVER_URL)');
    const res = await fetch(`${url}/v1/device`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ app_version: app.getVersion(), platform: process.platform }),
    });
    if (!res.ok) throw await errorFrom(res);
    const { token } = await res.json();
    if (typeof token !== 'string' || !token) throw new ApiError('bad_response', 'no token in /v1/device reply');
    store.state.set('deviceToken', token);
    return token;
  })().finally(() => {
    registering = null;
  });
  return registering;
}

/** fetch with the device token; on 401 registers again once and retries. */
async function authed(path, init = {}, retried = false) {
  const url = baseUrl();
  if (!url) throw new ApiError('server_unconfigured', 'no server URL (set CUE_SERVER_URL)');
  const token = await deviceToken({ refresh: retried });
  let res;
  try {
    res = await fetch(`${url}${path}`, { ...init, headers: { ...init.headers, authorization: `Bearer ${token}` } });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('offline', `can't reach ${url}`, { cause: err });
  }
  if (res.status === 401 && !retried) return authed(path, init, true);
  if (!res.ok) throw await errorFrom(res);
  return res;
}

// ---------------------------------------------------------------- ask

/**
 * Asks where to click. Streams the spoken text as it's generated, resolves with the Answer.
 * @param {{ question: string, snapshot: object, turns: import('../src/types').Turn[] }} req
 * @param {{ onSay?: (textSoFar: string) => void, signal?: AbortSignal }} [opts]
 * @returns {Promise<import('../src/types').Answer>}
 */
async function ask(req, { onSay, signal } = {}) {
  const timeout = AbortSignal.timeout(ASK_TIMEOUT_MS);
  const res = await authed('/v1/ask', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
    // The OS build ("10.0.22631") tells the server Windows 10 from 11, for its Settings reference.
    body: JSON.stringify({ ...req, windows: process.platform === 'win32' ? os.release() : undefined }),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });

  // A plain JSON reply is accepted too (handy while the server has no streaming yet).
  if (!res.headers.get('content-type')?.includes('text/event-stream')) {
    const answer = await res.json();
    onSay?.(answer.say ?? '');
    return answer;
  }

  let said = '';
  for await (const { event, data } of readSse(res.body)) {
    if (event === 'say') {
      said += typeof data === 'string' ? data : (data.text ?? '');
      onSay?.(said);
    } else if (event === 'answer') {
      return data;
    } else if (event === 'error') {
      throw new ApiError(data.code ?? 'server_error', data.message ?? 'server error');
    }
  }
  throw new ApiError('bad_response', 'stream ended without an answer');
}

// ---------------------------------------------------------------- refine

/**
 * Second look at a guessed point: a close-up from the sidecar's `zoom` → where exactly the
 * control is, in close-up px (docs/03-contracts/protocol.md, POST /v1/refine).
 * @param {{ question: string, say: string, image_png: string, image_size: {width: number, height: number} }} req
 * @param {{ signal?: AbortSignal }} [opts]
 * @returns {Promise<{found: boolean, x: number | null, y: number | null}>}
 */
async function refine(req, { signal } = {}) {
  const res = await authed('/v1/refine', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(req),
    signal,
  });
  return res.json();
}

// ---------------------------------------------------------------- speak

/**
 * Natural speech: streams PCM16 LE mono as it arrives (docs/03-contracts/protocol.md, POST /v1/speak).
 * Resolves once the whole answer has been received; errors before any audio reject.
 * @param {{ text: string, voice: string, language: string, speed: number }} req
 * @param {{ onStart?: (sampleRate: number) => void, onChunk: (pcm: Uint8Array) => void, signal?: AbortSignal }} opts
 */
async function speak(req, { onStart, onChunk, signal }) {
  const res = await authed('/v1/speak', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(req),
    signal,
  });
  onStart?.(Number(res.headers.get('x-cue-sample-rate')) || 24000);
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    if (value?.byteLength) onChunk(value);
  }
}

/**
 * The natural voices the server can speak with (its ElevenLabs account), default first.
 * @returns {Promise<import('../src/types').NaturalVoices>}
 */
async function voices() {
  const res = await authed('/v1/voices', { signal: AbortSignal.timeout(8000) });
  return res.json();
}

// ---------------------------------------------------------------- transcribe

/**
 * Opens a streaming speech-to-text session.
 * @param {{ language: string, onPartial?: (t: string) => void }} opts
 */
async function openTranscribe({ language, onPartial }) {
  const url = baseUrl();
  if (!url) throw new ApiError('server_unconfigured', 'no server URL (set CUE_SERVER_URL)');
  if (typeof WebSocket === 'undefined') throw new ApiError('unsupported', 'no WebSocket in this Node');
  const token = await deviceToken();
  const wsUrl = `${url.replace(/^http/, 'ws')}/v1/transcribe?token=${encodeURIComponent(token)}`;
  const ws = new WebSocket(wsUrl);
  ws.binaryType = 'arraybuffer';

  /** @type {Uint8Array[]} chunks sent before the socket opened */
  const queue = [];
  let finalText = null;
  let failed = null;
  let settle;
  const finished = new Promise((resolve, reject) => {
    settle = { resolve, reject };
  });
  // Errors surface through finish(); this only stops an early failure being "unhandled".
  finished.catch(() => {});

  ws.addEventListener('open', () => {
    ws.send(JSON.stringify({ type: 'start', language }));
    for (const c of queue.splice(0)) ws.send(c);
  });
  ws.addEventListener('message', (e) => {
    if (typeof e.data !== 'string') return;
    let msg;
    try {
      msg = JSON.parse(e.data);
    } catch {
      return;
    }
    if (typeof msg.partial === 'string') onPartial?.(msg.partial);
    if (typeof msg.final === 'string') {
      finalText = msg.final;
      settle.resolve(finalText);
    }
    if (msg.error) {
      failed = new ApiError(msg.error.code ?? 'stt_error', msg.error.message ?? String(msg.error));
      settle.reject(failed);
    }
  });
  ws.addEventListener('error', () => {
    failed ??= new ApiError('offline', `can't reach ${url} for speech-to-text`);
    settle.reject(failed);
  });
  ws.addEventListener('close', () => {
    if (finalText === null && !failed) settle.reject(new ApiError('stt_closed', 'speech-to-text closed without a result'));
  });

  return {
    /** @param {ArrayBuffer | Uint8Array} chunk PCM16 LE, 16 kHz mono */
    send(chunk) {
      const bytes = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
      if (ws.readyState === WebSocket.OPEN) ws.send(bytes);
      else if (ws.readyState === WebSocket.CONNECTING) queue.push(bytes);
    },
    /** Signals end of speech and resolves with the final transcript. */
    async finish() {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'stop' }));
      else if (ws.readyState === WebSocket.CONNECTING) {
        ws.addEventListener('open', () => ws.send(JSON.stringify({ type: 'stop' })), { once: true });
      }
      try {
        return await finished;
      } finally {
        ws.close();
      }
    },
    /** Drops the session without waiting for text. */
    abort() {
      ws.close();
    },
  };
}

module.exports = { ask, refine, speak, voices, openTranscribe };
