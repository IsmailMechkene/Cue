import { useEffect, useState, type CSSProperties } from 'react';
import { CueTriangle } from '../../components/icons';
import { TargetRing, Waveform } from '../../components/ui';
import { GuideStepBubble } from '../guide/GuideStepBubble';
import { ConfirmBanner } from '../guide/ConfirmBanner';
import { useSettings } from '../../hooks/useSettings';
import type { CursorSnapshot, Rect, Settings } from '../../types';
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

/**
 * One per display (electron/overlay.cjs): transparent, click-through, full-screen.
 * Draws Cue's triangle beside the real pointer, and at the target while pointing or guiding.
 * Everything it shows comes from the main process; it holds no state of its own.
 */
export function CursorOverlay() {
  const [settings] = useSettings();
  const [origin, setOrigin] = useState<Point>({ x: 0, y: 0 });
  const [bounds, setBounds] = useState<Rect | null>(null);
  const [pointer, setPointer] = useState<Point | null>(null);
  const [snap, setSnap] = useState<CursorSnapshot>({ state: 'idle', seq: 0 });
  const [level, setLevel] = useState(0);

  useEffect(() => {
    const api = window.cue;
    if (!api) return;
    api.cursor.get().then(setSnap);
    const offs = [
      api.overlay.onInit(({ bounds: b }) => {
        setBounds(b);
        setOrigin({ x: b.x, y: b.y });
      }),
      api.overlay.onPointer(setPointer),
      api.cursor.onState((s) => setSnap((prev) => (s.seq >= prev.seq ? s : prev))),
      api.cursor.onLevel(setLevel),
    ];
    return () => offs.forEach((off) => off());
  }, []);

  const size = SIZES[settings.cursorSize];
  const offset = OFFSETS[settings.cursorPosition];
  const reduce = settings.reduceMotion;

  // The target, if it's on this display.
  const target = snap.target ? local(snap.target, origin) : null;
  const targetHere =
    target && bounds ? target.x + target.width > 0 && target.y + target.height > 0 && target.x < bounds.width && target.y < bounds.height : false;

  const atTarget = (snap.state === 'pointing' || snap.state === 'guide') && targetHere && target;
  // Pointing elsewhere: this display shows nothing (the pointer may still be here).
  const hiddenHere = (snap.state === 'pointing' || snap.state === 'guide') && snap.target && !targetHere;

  let pos: Point | null = null;
  if (atTarget) {
    // Tip just under the control's bottom edge, a little in from the left: points up at it.
    pos = { x: target.x + Math.min(target.width / 2, 24), y: target.y + target.height + 4 };
  } else if (pointer && !hiddenHere) {
    pos = { x: pointer.x + offset.x, y: pointer.y + offset.y };
  }

  const caption = settings.captions ? snap.caption : undefined;
  const style = (p: Point) => ({ transform: `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)` }) as CSSProperties;

  return (
    <div className={`cursor-overlay ${reduce ? 'cursor-overlay--reduced' : ''}`} data-state={snap.state}>
      {atTarget && (
        <div className="cursor-overlay__ring" key={`ring-${snap.seq}`} style={{ ...style(target), width: target.width, height: target.height }}>
          <TargetRing />
        </div>
      )}

      {pos && (
        <div className={`cursor-overlay__cue ${atTarget ? 'cursor-overlay__cue--flying' : ''}`} style={style(pos)}>
          {snap.state === 'listening' ? (
            <Waveform level={level} />
          ) : (
            <CueTriangle
              size={size}
              outline={snap.state === 'thinking'}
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

          {snap.state === 'listening' && snap.transcript && <div className="cursor-overlay__bubble cursor-overlay__bubble--ghost">{snap.transcript}</div>}
          {snap.state === 'thinking' && snap.app && <div className="cursor-overlay__chip">Looking at {snap.app}</div>}
          {(snap.state === 'speaking' || snap.state === 'pointing' || snap.state === 'notFound') && caption && (
            <div className={`cursor-overlay__bubble ${snap.state === 'notFound' ? 'cursor-overlay__bubble--grey' : ''}`}>{caption}</div>
          )}
          {snap.state === 'guide' && snap.step && (
            <div
              className="cursor-overlay__interactive"
              onMouseEnter={() => window.cue?.overlay.setInteractive(true)}
              onMouseLeave={() => window.cue?.overlay.setInteractive(false)}
            >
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
                  onNext={() => window.cue?.guide.action('next')}
                  onStop={() => window.cue?.guide.action('stop')}
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
