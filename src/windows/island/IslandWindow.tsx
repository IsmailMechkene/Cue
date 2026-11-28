import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CursorSnapshot, CursorState, IslandModel, Rect } from '../../types';
import { useSettings } from '../../hooks/useSettings';
import { useChat } from '../../hooks/useChat';
import { useHistory } from '../../hooks/useHistory';
import { usePaused } from '../../hooks/usePaused';
import type { SettingsSection } from '../main/pages/settings/SettingsPage';
import { IslandShell } from './IslandShell';
import { IslandPanel, type IslandTabId } from './IslandPanel';
import { ChipRow } from './ChipRow';
import { CHIP_TIMEOUT_MS, centred, islandRects, layoutFor, offersClear, statusFor } from './islandView';
import './island.css';

type ChipState = 'hidden' | 'shown' | 'leaving';
/** Matches --island-chip-out-ms. */
const CHIP_OUT_MS = 130;

function useOsReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

/**
 * The island window (route #/island, electron/island.cjs). It only displays state: open/pinned
 * comes from the main process (islandModel.cjs), the status from the cursor state machine.
 * It reports where it is drawn so main can hit-test it; everything else is click-through.
 */
export function IslandWindow() {
  const [model, setModel] = useState<IslandModel>({ open: false, pinned: false });
  const [snap, setSnap] = useState<CursorSnapshot>({ state: 'idle', seq: 0 });
  const [capturing, setCapturing] = useState(false);
  const [tab, setTab] = useState<IslandTabId>('ask');
  const [section, setSection] = useState<SettingsSection>('talk');
  const [chipState, setChipState] = useState<ChipState>('hidden');
  const [chipHeld, setChipHeld] = useState(false);
  const [liveSize, setLiveSize] = useState<{ width: number; height: number } | null>(null);
  const [peek, setPeek] = useState(false);
  const [away, setAway] = useState(false);
  const chipsRef = useRef<HTMLDivElement>(null);
  const focusAfterPin = useRef<HTMLElement | null>(null);
  const prompted = useRef(false);
  const [settings] = useSettings();
  const chat = useChat();
  const history = useHistory();
  const [paused, setPaused] = usePaused();
  const osReduced = useOsReducedMotion();
  const reduced = settings.reduceMotion || osReduced;

  const status = statusFor(snap, { question: chat.pending ?? chat.turns.at(-1)?.question, captions: settings.captions });
  const layout = layoutFor(model.open, tab === 'settings', status);

  // ---- main-process state

  useEffect(() => {
    const api = window.cue;
    if (!api) return;
    let alive = true;
    api.island.getModel().then((m) => alive && setModel(m));
    api.cursor.get().then((s) => alive && setSnap((cur) => (s.seq >= cur.seq ? s : cur)));
    const offs = [
      api.island.onModel(setModel),
      api.island.onPeek(setPeek),
      api.island.onSuppressed(setAway),
      // Arrives just before the pinned model, so the Ask pane is showing when focus moves.
      api.island.onPrompt(() => {
        prompted.current = true;
        setTab('ask');
      }),
      // Drop stale snapshots: rapid talk-key presses must never step the pill backwards.
      api.cursor.onState((next) => setSnap((cur) => (next.seq < cur.seq ? cur : next))),
      api.overlay.onCapture((hidden) => {
        setCapturing(hidden);
        // Two frames: the blank one has to be on screen before the sidecar grabs it.
        if (hidden) requestAnimationFrame(() => requestAnimationFrame(() => api.overlay.captureReady()));
      }),
    ];
    return () => {
      alive = false;
      offs.forEach((off) => off());
    };
  }, []);

  // An answer just finished: offer the actions (unless turned off in Settings). A new question
  // takes them away at once.
  const prevState = useRef<CursorState>('idle');
  useEffect(() => {
    const prev = prevState.current;
    prevState.current = snap.state;
    if (offersClear(prev, snap.state)) setChipState(settings.suggestions ? 'shown' : 'hidden');
    else if (snap.state === 'listening' || snap.state === 'dictating' || snap.state === 'thinking' || snap.state === 'guide') setChipState('hidden');
  }, [snap.state]);

  // After every model change, tell main once the new frame is painted (it may be waiting to
  // reveal the window after handing focus back). Pinned: focus the field that was clicked, or the
  // Ask box when the tray opened it, so you can type straight away.
  useEffect(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => window.cue?.island.painted()));
    if (model.pinned) {
      const askBox = tab === 'ask' || prompted.current ? document.querySelector<HTMLInputElement>('.island-ask .island-input') : null;
      const field = focusAfterPin.current ?? askBox;
      focusAfterPin.current = null;
      prompted.current = false;
      field?.focus();
      // A dropdown clicked before the window had focus didn't open: open it now.
      if (field instanceof HTMLSelectElement) {
        try {
          field.showPicker();
        } catch {
          /* not allowed without a user gesture: a second click opens it */
        }
      }
    } else if (!model.open) {
      (document.activeElement as HTMLElement | null)?.blur();
    }
    // Only a model change should move focus, not a tab switch.
  }, [model]);

  // ---- actions: shown after an answer, leaves on its own unless hovered or focused

  const hideChips = useCallback(() => {
    setChipState((s) => (s === 'shown' ? 'leaving' : s));
  }, []);

  useEffect(() => {
    if (chipState === 'leaving') {
      const t = setTimeout(() => setChipState('hidden'), reduced ? 0 : CHIP_OUT_MS);
      return () => clearTimeout(t);
    }
    if (chipState === 'shown' && !chipHeld) {
      const t = setTimeout(hideChips, CHIP_TIMEOUT_MS);
      return () => clearTimeout(t);
    }
  }, [chipState, chipHeld, reduced, hideChips]);

  useEffect(() => {
    if (chipState === 'hidden') setChipHeld(false);
  }, [chipState]);

  // Turned off in Settings while showing: leave now.
  useEffect(() => {
    if (!settings.suggestions) hideChips();
  }, [settings.suggestions, hideChips]);

  // Only under the idle notch: the live card (a new question, a guide) takes their place.
  const showChips = chipState !== 'hidden' && layout === 'idle';

  // ---- hit and hover rects for main

  useLayoutEffect(() => {
    let chips: Rect | null = null;
    if (showChips && chipState === 'shown' && chipsRef.current) {
      const r = chipsRef.current.getBoundingClientRect();
      chips = { x: r.x, y: r.y, width: r.width, height: r.height };
    }
    window.cue?.island.setRects(islandRects(layout, chips, liveSize && centred(liveSize)));
  }, [layout, showChips, chipState, liveSize]);

  // ---- keyboard

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') window.cue?.island.dismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Buttons work without focus, so clicking them changes nothing about the window. Only a text
  // box or dropdown needs the keyboard: pin (main makes the window focusable), then focus it.
  const onPanelPointerDown = (target: EventTarget) => {
    if (model.pinned) return;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement)) return;
    focusAfterPin.current = target;
    window.cue?.island.pin();
  };

  return (
    <IslandShell
      layout={layout}
      status={status}
      reduced={reduced}
      capturing={capturing}
      onPanelPointerDown={onPanelPointerDown}
      onLiveSize={setLiveSize}
      peek={peek && layout === 'idle'}
      away={away}
      panel={
        <IslandPanel
          tab={tab}
          onTab={setTab}
          section={section}
          onSection={setSection}
          chat={chat}
          history={history}
          settings={settings}
          paused={paused}
          onPause={setPaused}
        />
      }
      chips={
        showChips && (
          <ChipRow
            ref={chipsRef}
            leaving={chipState === 'leaving'}
            onHold={setChipHeld}
            onReplay={
              chat.canReplay
                ? () => {
                    window.cue?.chat.replay();
                    hideChips();
                  }
                : undefined
            }
            suggestions={chat.suggestions ?? []}
            onAsk={(question) => {
              window.cue?.chat.ask(question);
              hideChips();
            }}
            onClear={() => {
              // Clear = forget the last answer: the next question starts a new chat.
              window.cue?.chat.newChat();
              hideChips();
            }}
          />
        )
      }
    />
  );
}
