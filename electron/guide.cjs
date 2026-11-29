// Multi-step guides. The pipeline hands over an answer with several steps; this walks them:
//   1. find the step's target: step 1 from the original snapshot, every later step (and every
//      re-check) on a fresh snapshot, because the screen changes as the user works
//   2. the server says whether the step is ready (here's the control), done (the screen already
//      shows its result: skip ahead) or off_track (the screen no longer fits the plan: re-plan
//      from what's on screen now)
//   3. irreversible step → ConfirmBanner first, nothing advances until Continue
//   4. advance when the user clicks inside the target (sidecar mouse hook) or presses Next
// Between steps, the ring appears as soon as the fresh screen is read when the step's label
// matches exactly one control there (stepMatch.cjs); the server's answer confirms or moves it.
// The user doesn't always follow along, so the screen is checked again after a click outside
// the target and after a while without progress.
const { screen } = require('electron');
const sidecar = require('./sidecar.cjs');
const api = require('./api.cjs');
const audio = require('./audio.cjs');
const coords = require('./coords.cjs');
const overlay = require('./overlay.cjs');
const { matchStep } = require('./stepMatch.cjs');

// Give the app time to react to a click (open the menu) before looking again.
const SETTLE_MS = 450;
// A step's first look found nothing (the menu may still have been opening): look once more.
const RETRY_MS = 1000;
// Without progress for this long, look at the screen again (twice at most per step).
const IDLE_CHECK_MS = [15000, 35000];
// Re-checks closer together than this are merged.
const MIN_CHECK_GAP_MS = 1500;
// Re-planning from the current screen, at most this many times per guide.
const MAX_REPLANS = 2;
// After the user types or presses a shortcut, look again once they've paused this long.
const KEY_QUIET_MS = 1200;

const HINTS = {
  notVisible: "I can't see it yet. Do this step yourself and press Next.",
  noScreen: "I can't check the screen right now. Do this step and press Next.",
  replanning: 'That went differently. Working out the steps from here…',
  lost: "This doesn't match the steps any more. Press Stop and ask again.",
};

/**
 * @param {{
 *   cursor: ReturnType<import('./state.cjs')['createCursorMachine']>,
 *   pipeline: ReturnType<import('./pipeline.cjs')['createPipeline']>,
 * }} deps
 */
/** True when a hint mostly says the same as the step, so showing both would be noise. */
function repeats(hint, step) {
  const words = (s) => new Set(String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  const a = words(hint);
  const b = words(step);
  if (a.size === 0) return true;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return shared / Math.min(a.size, b.size || 1) >= 0.6;
}

function createGuide({ cursor, pipeline }) {
  /**
   * @typedef {{
   *   gen: number, question: string, app: string, steps: import('../src/types').AnswerStep[],
   *   index: number, snapshot: any, physTarget: import('../src/types').Rect | null,
   *   target: import('../src/types').Rect | null, hint?: string, checking: boolean,
   *   confirmed: boolean, advancing: boolean, park?: {x: number, y: number},
   *   replans: number, spoken: string, lastCheck: number, idleTimers: NodeJS.Timeout[],
   *   pid?: number, keyTimer?: NodeJS.Timeout, retried?: boolean,
   * }} Guide
   */
  /** @type {Guide | null} */
  let active = null;
  let gen = 0;

  const live = (g, myGen) => active === g && g.gen === myGen;

  function watchClicks(enabled) {
    sidecar.notify('watch_clicks', { enabled });
  }

  // Where the bubble waits while a step has no target: where the pointer was when the guide
  // started, fixed for the whole guide, so it never runs away from the pointer.
  function parkFor(g) {
    if (!g.park) {
      const p = screen.getCursorScreenPoint();
      g.park = { x: p.x + 18, y: p.y + 16 };
    }
    return g.park;
  }

  /** Pushes the guide's current look to the overlay. */
  function render(g) {
    const step = g.steps[g.index];
    cursor.to('guide', {
      caption: step.say,
      target: g.target ?? undefined,
      step: { index: g.index, total: g.steps.length },
      irreversible: Boolean(g.target) && !g.confirmed,
      park: parkFor(g),
      hint: g.hint,
      checking: g.checking,
    });
  }

  /** Says a step out loud once, not again on every re-check. */
  function speakOnce(g) {
    const key = `${g.gen}:${g.index}:${g.steps[g.index].say}`;
    if (g.spoken === key) return;
    g.spoken = key;
    audio.speak(g.steps[g.index].say);
  }

  /**
   * Asks the server about the current step on a fresh snapshot. `onSnapshot` runs as soon as the
   * screen is read, before the server answers.
   * @param {Guide} g
   * @param {(snapshot: any) => void} [onSnapshot]
   * @returns {Promise<{status: 'ready'|'done'|'off_track'|'error', rect: any, irreversible?: boolean, say?: string}>}
   */
  async function look(g, onSnapshot) {
    // Look at the guide's own app (and its open menus), not whatever the pointer rests on.
    const snapshot = await pipeline.takeSnapshot({ preferPid: g.pid });
    if (!snapshot) return { status: 'error', rect: null };
    if (!g.pid && snapshot.pid) g.pid = snapshot.pid;
    onSnapshot?.(snapshot);
    try {
      const answer = await api.ask({
        question: g.question,
        snapshot,
        turns: [],
        guide: { steps: g.steps.map((s) => s.say), index: g.index },
        app: g.app || undefined,
      });
      const status = answer?.guide_status ?? 'ready';
      const say = String(answer?.say ?? '').trim() || g.steps[g.index].say;
      const rect = status === 'ready' ? await pipeline.resolveTarget(answer?.target, snapshot, { question: g.question, say }) : null;
      return { status, rect, irreversible: Boolean(answer?.irreversible), say: String(answer?.say ?? '').trim() };
    } catch (err) {
      console.warn('[guide] check failed:', err.code ?? err.message);
      return { status: 'error', rect: null };
    }
  }

  function setTarget(g, rect, irreversible) {
    g.target = rect;
    g.physTarget = rect ? coords.toPhysical(rect) : null;
    g.confirmed = !irreversible;
    g.checking = false;
    if (rect) g.hint = undefined;
    render(g);
  }

  function clearTarget(g) {
    g.target = null;
    g.physTarget = null;
  }

  /**
   * The step's control found on the fresh screen by its label, shown before the server answers.
   * The server's answer then confirms it, moves it, skips the step or re-plans.
   */
  async function quickTarget(g, snapshot) {
    const myGen = g.gen;
    const index = g.index;
    const step = g.steps[index];
    const id = matchStep(step.say, snapshot?.elements);
    if (!id) return;
    const rect = await pipeline.resolveTarget({ element_id: id }, snapshot, { question: g.question, say: step.say });
    if (!rect || !live(g, myGen) || g.index !== index || g.target || g.advancing) return;
    setTarget(g, rect, Boolean(step.irreversible));
    g.checking = true; // the server is still looking; a correction may follow
    speakOnce(g);
  }

  /** Shows step g.index: from the original snapshot when possible, otherwise by looking. */
  async function show(g) {
    const myGen = g.gen;
    const index = g.index;
    const step = g.steps[index];
    clearIdle(g);
    g.advancing = false;
    g.retried = false;
    // Later steps are spoken while Cue looks, so the voice covers the wait.
    if (index > 0) speakOnce(g);

    if (index === 0 && g.snapshot && step.target) {
      const snapshot = g.snapshot;
      g.snapshot = null; // later looks use fresh screens
      const rect = await pipeline.resolveTarget(step.target, snapshot, { question: g.question, say: step.say });
      if (!live(g, myGen) || g.index !== index) return;
      if (rect) {
        setTarget(g, rect, Boolean(step.irreversible));
        speakOnce(g);
        armIdle(g);
        return;
      }
    }
    await check(g, { first: true });
  }

  /**
   * Looks at the screen for the current step and reacts to what the server says.
   * `first`: the step is new, so the bubble shows "looking…" without a stale target.
   * `retry`: the step's planned second look, never merged with the first.
   */
  async function check(g, { first = false, retry = false } = {}) {
    const myGen = g.gen;
    const index = g.index;
    if (!first && (g.checking || (!retry && Date.now() - g.lastCheck < MIN_CHECK_GAP_MS))) return;
    g.lastCheck = Date.now();
    g.checking = true;
    if (first) {
      clearTarget(g);
      g.hint = undefined;
    }
    render(g);

    const result = await look(g, first ? (snapshot) => quickTarget(g, snapshot) : undefined);
    if (!live(g, myGen) || g.index !== index) return;
    g.checking = false;

    if (result.status === 'done') return advance(g);
    if (result.status === 'off_track') return replan(g);
    if (result.status === 'ready' && result.rect) {
      setTarget(g, result.rect, Boolean(g.steps[index].irreversible || result.irreversible));
    } else {
      // Nothing found this time. Keep an earlier target if there was one; otherwise say what to do.
      if (!g.target) {
        const own = result.say && !repeats(result.say, g.steps[index].say) ? result.say : '';
        g.hint = result.status === 'error' ? HINTS.noScreen : own || HINTS.notVisible;
      }
      render(g);
      // The first look may have come before the app finished reacting (a menu still opening).
      if (first && !g.target && !g.retried) {
        g.retried = true;
        setTimeout(() => {
          if (live(g, myGen) && g.index === index && !g.target && !g.advancing) check(g, { retry: true });
        }, RETRY_MS);
      }
    }
    speakOnce(g);
    armIdle(g);
  }

  /** The screen doesn't fit the plan: ask again from here and continue with the new steps. */
  async function replan(g) {
    const myGen = g.gen;
    clearTarget(g);
    if (g.replans >= MAX_REPLANS) {
      g.hint = HINTS.lost;
      g.checking = false;
      render(g);
      return;
    }
    g.replans++;
    g.hint = HINTS.replanning;
    g.checking = true;
    render(g);

    const snapshot = await pipeline.takeSnapshot({ preferPid: g.pid });
    let answer = null;
    if (snapshot) {
      try {
        // Name the app, so a re-plan gets the user back to it instead of answering for
        // whichever app happens to be in front now.
        answer = await api.ask({ question: g.question, snapshot, turns: [], app: g.app || undefined });
      } catch (err) {
        console.warn('[guide] re-plan failed:', err.code ?? err.message);
      }
    }
    if (!live(g, myGen)) return;

    const steps = Array.isArray(answer?.steps) ? answer.steps.filter((s) => s?.say) : [];
    if (steps.length >= 2) {
      g.steps = steps;
    } else if (answer?.target) {
      // One click left: finish with it as the last step.
      g.steps = [{ say: answer.say, target: answer.target, irreversible: Boolean(answer.irreversible) }];
    } else {
      g.checking = false;
      g.hint = answer?.say || HINTS.lost;
      render(g);
      return;
    }
    g.index = 0;
    g.snapshot = snapshot;
    g.hint = undefined;
    g.checking = false;
    show(g);
  }

  function clearIdle(g) {
    for (const t of g.idleTimers) clearTimeout(t);
    g.idleTimers = [];
    clearTimeout(g.keyTimer);
  }

  /** Looks again after a while without progress (the user may have done it by keyboard). */
  function armIdle(g) {
    clearIdle(g);
    const myGen = g.gen;
    const index = g.index;
    g.idleTimers = IDLE_CHECK_MS.map((ms) =>
      setTimeout(() => {
        if (live(g, myGen) && g.index === index && !g.advancing && (g.confirmed || !g.target)) check(g);
      }, ms),
    );
  }

  function finish() {
    const g = active;
    if (!g) return;
    clearIdle(g);
    active = null;
    gen++;
    watchClicks(false);
    audio.cancelSpeech();
    if (cursor.get().state === 'guide') cursor.to('idle');
  }

  /** On to the next step (or done). */
  function advance(g) {
    if (g.index + 1 >= g.steps.length) return finish();
    g.index++;
    clearTarget(g);
    g.hint = undefined;
    show(g);
  }

  function start({ question, app, steps, snapshot }) {
    finish();
    gen++;
    active = {
      gen,
      question,
      app,
      steps,
      index: 0,
      snapshot,
      pid: snapshot?.pid || undefined,
      physTarget: null,
      target: null,
      checking: false,
      confirmed: false,
      advancing: false,
      replans: 0,
      spoken: '',
      lastCheck: 0,
      idleTimers: [],
    };
    watchClicks(true);
    show(active);
  }

  sidecar.on('click', ({ x, y }) => {
    const g = active;
    if (!g || g.advancing) return;
    // Clicks on Cue's own bubble (Next, Stop, Continue) are not the user working the app.
    if (overlay.isOverBubble()) return;
    const myGen = g.gen;
    const index = g.index;

    if (g.physTarget && g.confirmed && coords.hit({ x, y }, g.physTarget)) {
      // The click that completes the step.
      g.advancing = true;
      clearIdle(g);
      setTimeout(() => {
        if (live(g, myGen) && g.index === index) advance(g);
      }, SETTLE_MS);
      return;
    }
    // Anywhere else: the user went their own way. Once the app has reacted, look again; the
    // server says whether the step is still ready, already done, or the plan no longer fits.
    setTimeout(() => {
      if (live(g, myGen) && g.index === index && !g.advancing) check(g);
    }, SETTLE_MS);
  });

  // A key press may have done the step (Alt+O, Enter, a shortcut): look again once typing pauses.
  sidecar.on('key', () => {
    const g = active;
    if (!g || g.advancing) return;
    const myGen = g.gen;
    const index = g.index;
    clearTimeout(g.keyTimer);
    g.keyTimer = setTimeout(() => {
      if (live(g, myGen) && g.index === index && !g.advancing) check(g);
    }, KEY_QUIET_MS);
  });

  pipeline.on('guide', start);
  // Talking or typing a new question ends the guide.
  pipeline.on('cancel', () => {
    if (active) finish();
  });

  return {
    /** From the guide bubble / confirm banner in the overlay. */
    action(kind) {
      const g = active;
      if (!g) return;
      if (kind === 'stop') finish();
      else if (kind === 'next') {
        if (g.target && !g.confirmed) return;
        advance(g);
      } else if (kind === 'confirm' && !g.confirmed) {
        g.confirmed = true;
        render(g);
        armIdle(g);
      }
    },
    isActive: () => Boolean(active),
  };
}

module.exports = { createGuide, repeats };
