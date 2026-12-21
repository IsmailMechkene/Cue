// Client for the local Python helper (sidecar/, see docs/03-contracts/protocol.md).
// One JSON object per line over stdio:
//   → {"id": 1, "method": "snapshot", "params": {...}}
//   ← {"id": 1, "result": {...}}            or {"id": 1, "error": {"code": "...", "message": "..."}}
//   ← {"event": "talk_down", "data": {...}}  (unsolicited, no id)
// Anything the sidecar prints to stderr is logged, never parsed.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { EventEmitter } = require('node:events');
const { app } = require('electron');

const DEFAULT_TIMEOUT_MS = 5000;
const RESTART_DELAYS_MS = [500, 1000, 2000, 5000, 10000, 30000];
// A run that lasts this long resets the backoff.
const HEALTHY_AFTER_MS = 10000;

const events = new EventEmitter();
/** @type {import('node:child_process').ChildProcess | null} */
let child = null;
let nextId = 1;
/** @type {Map<number, {resolve: Function, reject: Function, timer: NodeJS.Timeout, method: string}>} */
const pending = new Map();
let restartAttempt = 0;
let restartTimer;
let stopping = false;
let startedAt = 0;
/** @type {'stopped' | 'starting' | 'ready' | 'unavailable'} */
let status = 'stopped';
let warnedMissing = false;

/** Picks how to launch the sidecar: the packaged exe, or Python in dev. */
function command() {
  // Dev override: any script or exe that speaks the protocol (.py → python, .js/.cjs → node).
  const custom = process.env.CUE_SIDECAR_CMD;
  if (custom && !app.isPackaged) {
    const cwd = path.dirname(custom);
    if (/\.py$/i.test(custom)) return { cmd: process.env.CUE_PYTHON || 'python', args: ['-u', custom], cwd };
    if (/\.c?js$/i.test(custom)) return { cmd: process.execPath, args: [custom], cwd, env: { ELECTRON_RUN_AS_NODE: '1' } };
    return { cmd: custom, args: [], cwd };
  }
  if (app.isPackaged) {
    const exe = path.join(process.resourcesPath, 'sidecar.exe');
    return fs.existsSync(exe) ? { cmd: exe, args: [], cwd: process.resourcesPath } : null;
  }
  const dir = path.join(__dirname, '..', 'sidecar');
  if (!fs.existsSync(path.join(dir, 'cue_sidecar'))) return null;
  const venv = path.join(dir, '.venv', 'Scripts', 'python.exe');
  const python = process.env.CUE_PYTHON || (fs.existsSync(venv) ? venv : 'python');
  return { cmd: python, args: ['-u', '-m', 'cue_sidecar'], cwd: dir };
}

function setStatus(next) {
  if (status === next) return;
  status = next;
  events.emit('status', status);
}

function failAll(reason) {
  for (const [id, p] of pending) {
    clearTimeout(p.timer);
    p.reject(Object.assign(new Error(reason), { code: 'sidecar_gone', method: p.method }));
    pending.delete(id);
  }
}

function handleLine(line) {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    console.warn('[sidecar] not JSON:', line.slice(0, 200));
    return;
  }
  if (typeof msg.event === 'string') {
    if (msg.event === 'ready') setStatus('ready');
    events.emit(msg.event, msg.data ?? {});
    return;
  }
  const p = pending.get(msg.id);
  if (!p) return;
  pending.delete(msg.id);
  clearTimeout(p.timer);
  if (msg.error) p.reject(Object.assign(new Error(msg.error.message || msg.error.code), { code: msg.error.code, method: p.method }));
  else p.resolve(msg.result);
}

function scheduleRestart() {
  if (stopping) return;
  if (Date.now() - startedAt > HEALTHY_AFTER_MS) restartAttempt = 0;
  const delay = RESTART_DELAYS_MS[Math.min(restartAttempt++, RESTART_DELAYS_MS.length - 1)];
  clearTimeout(restartTimer);
  restartTimer = setTimeout(start, delay);
}

/** Spawns the sidecar if it isn't running. Safe to call repeatedly. */
function start() {
  if (child || stopping) return;
  const launch = command();
  if (!launch) {
    if (!warnedMissing) console.warn('[sidecar] not found (sidecar/cue_sidecar or resources/sidecar.exe); hotkey, capture and UIA are off');
    warnedMissing = true;
    setStatus('unavailable');
    return;
  }
  setStatus('starting');
  startedAt = Date.now();
  const proc = spawn(launch.cmd, launch.args, {
    cwd: launch.cwd,
    env: { ...process.env, ...launch.env },
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });
  child = proc;

  let buffer = '';
  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data', (chunk) => {
    buffer += chunk;
    let nl;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      handleLine(buffer.slice(0, nl));
      buffer = buffer.slice(nl + 1);
    }
  });
  proc.stderr.setEncoding('utf8');
  proc.stderr.on('data', (chunk) => process.stderr.write(`[sidecar] ${chunk}`));

  const onGone = (why) => {
    if (child !== proc) return;
    child = null;
    failAll(`sidecar ${why}`);
    setStatus(stopping ? 'stopped' : 'unavailable');
    scheduleRestart();
  };
  proc.on('error', (err) => {
    console.warn('[sidecar] failed to start:', err.message);
    onGone('failed to start');
  });
  proc.on('exit', (code, signal) => {
    if (!stopping) console.warn(`[sidecar] exited (code ${code}, signal ${signal})`);
    onGone('exited');
  });

  // The sidecar may send {"event":"ready"} itself; a successful ping counts too.
  call('ping', {}, { timeout: 3000 }).then(
    () => setStatus('ready'),
    () => {},
  );
}

/**
 * Sends a request and resolves with its result.
 * @param {string} method
 * @param {object} [params]
 * @param {{ timeout?: number }} [opts]
 * @returns {Promise<any>}
 */
function call(method, params = {}, { timeout = DEFAULT_TIMEOUT_MS } = {}) {
  if (!child || !child.stdin.writable) {
    return Promise.reject(Object.assign(new Error('sidecar not running'), { code: 'sidecar_unavailable', method }));
  }
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(Object.assign(new Error(`${method} timed out after ${timeout} ms`), { code: 'timeout', method }));
    }, timeout);
    pending.set(id, { resolve, reject, timer, method });
    child.stdin.write(`${JSON.stringify({ id, method, params })}\n`);
  });
}

/** Fire-and-forget variant for settings pushes; failures are only logged. */
function notify(method, params) {
  call(method, params).catch((err) => {
    if (err.code !== 'sidecar_unavailable') console.warn(`[sidecar] ${method}:`, err.message);
  });
}

function stop() {
  stopping = true;
  clearTimeout(restartTimer);
  if (!child) return;
  // Closing stdin is the clean shutdown signal (the sidecar exits on EOF).
  child.stdin.end();
  const proc = child;
  setTimeout(() => {
    if (proc.exitCode === null) proc.kill();
  }, 1000);
}

module.exports = {
  start,
  stop,
  call,
  notify,
  /** Subscribes to a sidecar event (talk_down, talk_up, click, status). Returns an unsubscribe function. */
  on(event, fn) {
    events.on(event, fn);
    return () => events.off(event, fn);
  },
  status: () => status,
};
