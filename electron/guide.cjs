// Multi-step guides. The pipeline hands over an answer with several steps; this walks them:
//   1. point at the step's target (step 1 from the original snapshot, later steps re-targeted
//      on a fresh snapshot, because the screen changed when the user clicked)
//   2. irreversible step → ConfirmBanner first, nothing advances until Continue
//   3. advance when the user clicks inside the target (sidecar mouse hook) or presses Next
// Finished guides are saved (store.guides) and can be run again; a re-run re-targets every
// step live and never reuses old coordinates.
const sidecar = require('./sidecar.cjs');
const api = require('./api.cjs');
const audio = require('./audio.cjs');
const store = require('./store.cjs');
const { screen } = require('electron');
const coords = require('./coords.cjs');

// Give the app time to react to the click (open the menu) before re-capturing.
const SETTLE_MS = 600;

/**
 * @param {{
 *   cursor: ReturnType<import('./state.cjs')['createCursorMachine']>,
 *   pipeline: ReturnType<import('./pipeline.cjs')['createPipeline']>,
 * }} deps
 */
function createGuide({ cursor, pipeline }) {
  /**
   * @type {null | {
   *   gen: number, question: string, app: string, steps: import('../src/types').AnswerStep[],
   *   index: number, snapshot: any, physTarget: import('../src/types').Rect | null,
   *   confirmed: boolean, advancing: boolean, savedId?: string,
   * }}
   */
  let active = null;
  let gen = 0;

  function watchClicks(enabled) {
    sidecar.notify('watch_clicks', { enabled });
  }

  async function targetFor(g, index) {
    const step = g.steps[index];
    if (index === 0 && g.snapshot && step.target) return { rect: await pipeline.resolveTarget(step.target, g.snapshot) };
    // Later steps (and every step of a re-run): ask again on what's on screen now.
    const snapshot = await pipeline.takeSnapshot();
    if (!snapshot) return { rect: null };
    try {
      const answer = await api.ask({
        question: g.question,
        snapshot,
        turns: [],
        guide: { steps: g.steps.map((s) => s.say), index },
      });
      // Saved guides only keep the text, so the server's flag is what marks a risky step there.
      return { rect: await pipeline.resolveTarget(answer?.target, snapshot), irreversible: Boolean(answer?.irreversible) };
    } catch (err) {
      console.warn('[guide] re-target failed:', err.code ?? err.message);
      return { rect: null };
    }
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

  async function show(g) {
    const step = g.steps[g.index];
    // Keep the bubble up (without a ring) while the target is worked out.
    cursor.to('guide', { caption: step.say, step: { index: g.index, total: g.steps.length }, park: parkFor(g), checking: true });
    const { rect: target, irreversible } = await targetFor(g, g.index);
    if (active !== g || g.gen !== gen) return;
    g.physTarget = target ? coords.toPhysical(target) : null;
    g.confirmed = !(step.irreversible || irreversible);
    g.advancing = false;
    cursor.to('guide', {
      caption: step.say,
      target: target ?? undefined,
      step: { index: g.index, total: g.steps.length },
      irreversible: !g.confirmed,
      park: parkFor(g),
    });
    audio.speak(step.say);
  }

  function finish(completed) {
    const g = active;
    if (!g) return;
    active = null;
    gen++;
    watchClicks(false);
    audio.cancelSpeech();
    if (completed) store.guides.save({ title: g.question, app: g.app, steps: g.steps.map((s) => s.say) });
    if (cursor.get().state === 'guide') cursor.to('idle');
  }

  function next() {
    const g = active;
    if (!g || !g.confirmed) return;
    if (g.index + 1 >= g.steps.length) return finish(true);
    g.index++;
    show(g);
  }

  function start({ question, app, steps, snapshot }) {
    finish(false);
    gen++;
    active = { gen, question, app, steps, index: 0, snapshot, physTarget: null, confirmed: false, advancing: false };
    watchClicks(true);
    show(active);
  }

  // The click that completes a step: inside the target, while not waiting for a confirm.
  sidecar.on('click', ({ x, y }) => {
    const g = active;
    if (!g || !g.physTarget || !g.confirmed || g.advancing) return;
    if (!coords.hit({ x, y }, g.physTarget)) return;
    g.advancing = true;
    const myGen = g.gen;
    setTimeout(() => {
      if (active === g && g.gen === myGen) next();
    }, SETTLE_MS);
  });

  pipeline.on('guide', start);
  // Talking or typing a new question ends the guide.
  pipeline.on('cancel', () => {
    if (active) finish(false);
  });

  return {
    /** From the guide bubble / confirm banner in the overlay. */
    action(kind) {
      const g = active;
      if (!g) return;
      if (kind === 'stop') finish(false);
      else if (kind === 'next') next();
      else if (kind === 'confirm' && !g.confirmed) {
        g.confirmed = true;
        cursor.patch({ irreversible: false });
      }
    },
    /** Guides page → Run guide. */
    runSaved(id) {
      const saved = store.guides.get(id);
      if (!saved) return;
      pipeline.cancel();
      start({ question: saved.title, app: saved.app, steps: saved.steps.map((say) => ({ say, target: null })), snapshot: null });
    },
    isActive: () => Boolean(active),
  };
}

module.exports = { createGuide };
