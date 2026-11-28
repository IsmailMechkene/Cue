// The island's open/closed logic. Pure: no Electron imports, timers injected, so it can be
// unit-tested. island.cjs feeds it pointer, pin, dismiss and busy events and applies the result.
//
//   closed ──(pointer rests REST_MS on the hover region; Cue's cursor fills a ring)──► open (hover)
//   open (hover) ──(pointer outside GRACE_MS)──► closed      re-entry cancels the close
//   any ──pin()──► open + pinned (focusable)                 click in the panel, tray left-click
//   any ──dismiss()──► closed                                Escape, blur, ask sent, guide run
//   listening / thinking (busy) ──► closed, no hover-open until idle again
// After a dismiss with the pointer still on the island, it stays closed until the pointer
// leaves once (Escape while hovering must not reopen 250 ms later).

// Long enough that passing the top edge on the way to a tab or title bar never opens it; the
// overlay shows the wait as a ring filling around Cue's cursor (onPeek).
const REST_MS = 1500;
// Slipping off the panel by mistake: come back within this and it stays open.
const GRACE_MS = 600;

/**
 * @param {{
 *   onChange?: (s: { open: boolean, pinned: boolean }) => void,
 *   onPeek?: (peeking: boolean) => void,
 *   setTimer?: (fn: () => void, ms: number) => unknown,
 *   clearTimer?: (t: unknown) => void,
 *   restMs?: number,
 *   graceMs?: number,
 * }} [opts]
 */
function createIslandModel({
  onChange = () => {},
  onPeek = () => {},
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (t) => clearTimeout(/** @type {any} */ (t)),
  restMs = REST_MS,
  graceMs = GRACE_MS,
} = {}) {
  let open = false;
  let pinned = false;
  let inside = false;
  let busy = false;
  let suppressed = false;
  /** @type {unknown} */
  let openTimer = null;
  /** @type {unknown} */
  let closeTimer = null;

  const emit = () => onChange({ open, pinned });

  /** The pointer is resting on the notch and the panel is about to open: the notch leans in. */
  function cancelOpen() {
    if (openTimer === null) return;
    clearTimer(openTimer);
    openTimer = null;
    onPeek(false);
  }
  function cancelClose() {
    if (closeTimer !== null) clearTimer(closeTimer);
    closeTimer = null;
  }

  function set(nextOpen, nextPinned) {
    if (nextOpen === open && nextPinned === pinned) return;
    open = nextOpen;
    pinned = nextPinned;
    emit();
  }

  return {
    get: () => ({ open, pinned }),

    /** Called on every pointer poll: is the pointer inside the hover region right now? */
    pointer(isInside) {
      if (isInside === inside) return;
      inside = isInside;
      if (inside) {
        cancelClose();
        if (open || busy || suppressed || openTimer !== null) return;
        openTimer = setTimer(() => {
          openTimer = null;
          onPeek(false);
          if (inside && !busy && !suppressed) set(true, pinned);
        }, restMs);
        onPeek(true);
      } else {
        suppressed = false;
        cancelOpen();
        if (!open || pinned || closeTimer !== null) return;
        closeTimer = setTimer(() => {
          closeTimer = null;
          if (!inside && !pinned) set(false, false);
        }, graceMs);
      }
    },

    /** Click inside the panel or tray left-click: open, take focus, stop closing on hover-out. */
    pin() {
      if (busy) return;
      cancelOpen();
      cancelClose();
      suppressed = false;
      set(true, true);
    },

    /** Tray left-click: open pinned, or close if it already is. */
    togglePinned() {
      if (open && pinned) this.dismiss();
      else this.pin();
    },

    /** Pinned without focus (island.cjs): keep it open, but as a hover panel again. */
    unpin() {
      if (!pinned) return;
      set(open, false);
      if (!inside && open && closeTimer === null) {
        closeTimer = setTimer(() => {
          closeTimer = null;
          if (!inside && !pinned) set(false, false);
        }, graceMs);
      }
    },

    dismiss() {
      cancelOpen();
      cancelClose();
      if (inside) suppressed = true;
      set(false, false);
    },

    /** Listening / thinking: the status pill owns the island. */
    setBusy(isBusy) {
      if (isBusy === busy) return;
      busy = isBusy;
      if (busy) this.dismiss();
    },
  };
}

module.exports = { createIslandModel, REST_MS, GRACE_MS };
