// The cursor state machine. Pure: no Electron imports, so it can be unit-tested.
// The main process owns the one instance (pipeline.cjs drives it); renderers only display
// the snapshots it emits on `cursor:state`.
//
//   idle → listening → thinking → speaking | pointing | notFound → idle
//   idle → dictating → idle (text typed) | notFound (nothing heard, typing failed)
//   guide is entered from thinking (multi-step answer) and left to idle.
// Talking or dictating again interrupts any non-idle state.

/** @typedef {import('../src/types').CursorState} CursorState */
/** @typedef {import('../src/types').CursorSnapshot} CursorSnapshot */

/** @type {Record<CursorState, CursorState[]>} */
const TRANSITIONS = {
  idle: ['listening', 'dictating', 'thinking', 'guide'],
  listening: ['thinking', 'dictating', 'idle'],
  dictating: ['listening', 'notFound', 'idle'],
  thinking: ['speaking', 'pointing', 'notFound', 'guide', 'listening', 'dictating', 'idle'],
  speaking: ['pointing', 'notFound', 'guide', 'listening', 'dictating', 'thinking', 'idle'],
  pointing: ['speaking', 'listening', 'dictating', 'thinking', 'idle'],
  notFound: ['listening', 'dictating', 'thinking', 'idle'],
  guide: ['guide', 'listening', 'dictating', 'thinking', 'idle'],
};

/**
 * @param {(snap: CursorSnapshot) => void} [onChange]
 */
function createCursorMachine(onChange = () => {}) {
  /** @type {CursorSnapshot} */
  let snap = { state: 'idle', seq: 0 };

  const emit = () => onChange(snap);

  return {
    /** @returns {CursorSnapshot} */
    get: () => snap,
    /** @param {CursorState} next */
    can: (next) => next === snap.state || TRANSITIONS[snap.state].includes(next),
    /**
     * Moves to `next`, replacing the per-state data. Throws on a move the table doesn't allow,
     * so pipeline bugs show up instead of leaving the overlay in a wrong state.
     * @param {CursorState} next
     * @param {Omit<CursorSnapshot, 'state' | 'seq'>} [data]
     */
    to(next, data = {}) {
      if (!(next in TRANSITIONS)) throw new Error(`unknown cursor state "${next}"`);
      if (next !== snap.state && !TRANSITIONS[snap.state].includes(next)) {
        throw new Error(`invalid cursor transition ${snap.state} → ${next}`);
      }
      snap = { ...data, state: next, seq: snap.seq + 1 };
      emit();
      return snap;
    },
    /**
     * Merges data into the current state without changing it (caption streaming in,
     * live transcript, mic level).
     * @param {Partial<Omit<CursorSnapshot, 'state' | 'seq'>>} data
     */
    patch(data) {
      snap = { ...snap, ...data, state: snap.state, seq: snap.seq + 1 };
      emit();
      return snap;
    },
    /** Back to idle from anywhere (Esc, pause, errors). */
    reset() {
      snap = { state: 'idle', seq: snap.seq + 1 };
      emit();
      return snap;
    },
  };
}

module.exports = { createCursorMachine, TRANSITIONS };
