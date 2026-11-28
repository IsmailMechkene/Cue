import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CueTriangle } from '../../components/icons';
import { TargetRing, Waveform } from '../../components/ui';
import { GuideStepBubble } from '../guide/GuideStepBubble';
import { ConfirmBanner } from '../guide/ConfirmBanner';
import { useSettings } from '../../hooks/useSettings';
import type { CursorSnapshot, Rect, Settings } from '../../types';
import { Placed } from './Placed';
import { HitArea } from './HitArea';
import { DwellRing } from './DwellRing';
import { clampPoint, type Box } from './placement';
import { useGlide } from './useGlide';
import './overlay.css';

const SIZES: Record<Settings['cursorSize'], number> = { small: 16, medium: 20, large: 26 };

/** Where the triangle sits relative to the real pointer's tip, per Settings → Position. */
const OFFSETS: Record<Settings['cursorPosition'], { x: number; y: number }> = {
  beside: { x: 18, y: 16 },
  below: { x: 4, y: 26 },
  above: { x: 16, y: -26 },
};

type Point = { x: number; y: number };

const local = (r: Rect, origin: Point): Rect => ({ ...r, x: r.x - origin.x, y: r.y - origin.y });
const onArea = (r: Box, area: { width: number; height: number }) =>
  r.x + r.width > 0 && r.y + r.height > 0 && r.x < area.width && r.y < area.height;

/**
 * One per display (electron/overlay.cjs): transparent, click-through, full-screen.
 * Draws Cue's triangle beside the real pointer, and at the target while pointing or guiding.
 * Bubbles are placed by `placeBubble` so they stay on this display and never cover the target.
 * During a guide nothing follows the pointer: the bubble sits at the target, or at `park`.
 * Moves to a target or park spot glide (useGlide); bubbles there wait until Cue has landed.
 * Everything it shows comes from the main process; it holds no state of its own.
 */
export function CursorOverlay() {
  const [settings] = useSettings();
  const [origin, setOrigin] = useState<Point>({ x: 0, y: 0 });
  const [bounds, setBounds] = useState<Rect | null>(null);
  const [pointer, setPointer] = useState<Point | null>(null);
  const [snap, setSnap] = useState<CursorSnapshot>({ state: 'idle', seq: 0 });
  const [level, setLevel] = useState(0);
  // > 0 while the pointer rests on the island: the triangle becomes a ring filling over that long.
  const [dwell, setDwell] = useState(0);
  const [dwellKey, setDwellKey] = useState(0);
  // Hidden for the instant the sidecar grabs the screen, so the model never sees Cue itself.
  const [capturing, setCapturing] = useState(false);
  const cueRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const api = window.cue;
    if (!api) return;
    api.cursor.get().then(setSnap);
    const init = (info: { bounds: Rect } | null) => {
      if (!info) return;
      setBounds(info.bounds);
      setOrigin({ x: info.bounds.x, y: info.bounds.y });
    };
    // Ask as well as listen: overlay:init can arrive before this effect subscribes.
    api.overlay.getInit().then(init);
    const offs = [
      api.overlay.onInit(init),
      api.overlay.onPointer(setPointer),
      api.overlay.onDwell((ms) => {
        setDwell(ms);
        if (ms) setDwellKey((k) => k + 1);
      }),
      api.cursor.onState((s) => setSnap((prev) => (s.seq >= prev.seq ? s : prev))),
      api.cursor.onLevel(setLevel),
      api.overlay.onCapture(setCapturing),
    ];
    return () => offs.forEach((off) => off());
  }, []);

  // Once a blank frame has been painted, tell main the screen can be grabbed.
  useEffect(() => {
    if (!capturing) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => window.cue?.overlay.captureReady());
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [capturing]);

  // Until the display's bounds arrive, the window's own size is the same thing.
  const area = bounds ? { width: bounds.width, height: bounds.height } : { width: window.innerWidth, height: window.innerHeight };
  const size = SIZES[settings.cursorSize];
  const offset = OFFSETS[settings.cursorPosition];
  const reduce = settings.reduceMotion;
  const guiding = snap.state === 'guide';

  // The target, if it's on this display.
  const target = snap.target ? local(snap.target, origin) : null;
  const targetHere = target ? onArea(target, area) : false;
  const atTarget = (snap.state === 'pointing' || guiding) && targetHere && target ? target : null;

  // A guide step without a target stays where main parked it, on the display that holds that spot.
  const park = guiding && !snap.target && snap.park ? { x: snap.park.x - origin.x, y: snap.park.y - origin.y } : null;
  const parkHere = park ? onArea({ ...park, width: 1, height: 1 }, area) : false;

  let pos: Point | null = null;
  if (atTarget) {
    const below = atTarget.y + atTarget.height + 4;
    pos =
      below + size <= area.height
        ? // Tip just under the control's bottom edge, a little in from the left: points up at it.
          clampPoint({ x: atTarget.x + Math.min(atTarget.width / 2, 24), y: below }, size, area)
        : // No room below (taskbar, bottom edge): the tip rests on the control's centre, like a hover.
          clampPoint({ x: atTarget.x + atTarget.width / 2, y: atTarget.y + atTarget.height / 2 }, size, area);
  } else if (guiding) {
    pos = parkHere && park ? clampPoint(park, size, area) : null;
  } else if (snap.state === 'pointing' && snap.target) {
    pos = null; // pointing at another display
  } else if (pointer) {
    pos = clampPoint({ x: pointer.x + offset.x, y: pointer.y + offset.y }, size, area);
  }
  const following = !atTarget && !guiding && Boolean(pos);
  const flying = useGlide(cueRef, pos, following ? 'follow' : 'fly', reduce);
  const landed = !flying;

  if (!pos) {
    return (
      <div className="cursor-overlay" data-state={snap.state}>
        <div ref={cueRef} className="cursor-overlay__cue cursor-overlay__cue--away" />
      </div>
    );
  }

  // Bubbles sit beside the target and the triangle under it together, or beside the triangle.
  const anchor: Box = atTarget
    ? { x: atTarget.x, y: atTarget.y, width: Math.max(atTarget.width, size), height: pos.y + size - atTarget.y }
    : { x: pos.x, y: pos.y, width: size, height: size };

  const caption = settings.captions ? snap.caption : undefined;
  const style = (p: Point) => ({ transform: `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)` }) as CSSProperties;

  // The cursor carries what Cue says (the answer, the step to click), next to what it points at.
  // Your words, "Looking at …" and guide progress live in the island, so they never show twice:
  // while Cue is listening or looking, the cursor is just the waveform or the drawing triangle.
  let bubble: React.ReactNode = null;
  if (!landed) {
    bubble = null; // on the way: the bubble shows once Cue is there
  } else if (guiding && snap.step && snap.checking && !snap.target && !snap.hint) {
    bubble = null; // still finding this step's control: the triangle draws itself until it does
  } else if (guiding && snap.step) {
    bubble = (
      <HitArea>
        {snap.irreversible ? (
          <ConfirmBanner
            title={snap.caption ?? 'This step can’t be undone'}
            detail="Cue will wait until you continue"
            onAction={() => window.cue?.guide.action('confirm')}
            onCancel={() => window.cue?.guide.action('stop')}
          />
        ) : (
          <GuideStepBubble
            step={snap.step.index + 1}
            total={snap.step.total}
            text={snap.caption ?? ''}
            hint={snap.hint}
            checking={snap.checking}
            onNext={() => window.cue?.guide.action('next')}
            onStop={() => window.cue?.guide.action('stop')}
          />
        )}
      </HitArea>
    );
  } else if ((snap.state === 'speaking' || snap.state === 'pointing' || snap.state === 'notFound') && caption) {
    bubble = <div className={`cursor-overlay__bubble ${snap.state === 'notFound' ? 'cursor-overlay__bubble--grey' : ''}`}>{caption}</div>;
  }

  return (
    <div
      className={`cursor-overlay ${reduce ? 'cursor-overlay--reduced' : ''} ${capturing ? 'cursor-overlay--capture' : ''}`}
      data-state={snap.state}
    >
      {atTarget && landed && (
        <div className="cursor-overlay__ring" key={`ring-${atTarget.x},${atTarget.y},${atTarget.width},${atTarget.height}`} style={{ ...style(atTarget), width: atTarget.width, height: atTarget.height }}>
          <TargetRing />
        </div>
      )}

      <div ref={cueRef} className="cursor-overlay__cue">
        {snap.state === 'listening' || snap.state === 'dictating' ? (
          <Waveform level={level} />
        ) : dwell > 0 && snap.state === 'idle' ? (
          <DwellRing key={dwellKey} ms={dwell} size={size} />
        ) : (
          <CueTriangle
            size={size}
            outline={snap.state === 'thinking' || (guiding && snap.checking)}
            className={
              snap.state === 'idle'
                ? 'anim-drift'
                : snap.state === 'speaking'
                  ? 'anim-pulse'
                  : snap.state === 'notFound'
                    ? 'cursor-overlay__shake'
                    : ''
            }
          />
        )}
      </div>

      {bubble && (
        // Keyed per guide step / answer, so a new one is measured and placed afresh.
        <Placed key={guiding ? `step-${snap.step?.index}-${snap.checking && !snap.target && !snap.hint ? 'looking' : 'shown'}` : snap.state} anchor={anchor} area={area}>
          {bubble}
        </Placed>
      )}
    </div>
  );
}
