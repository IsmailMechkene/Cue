import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import '../../../src/styles/index.css';
import '../../../src/windows/island/island.css';
import { CueTriangle } from '../../../src/components/icons/CueTriangle';
import { MousePointer } from '../../../src/components/icons/MousePointer';
import { TargetRing } from '../../../src/components/ui/Misc';
import { CueBubble } from '../../../src/components/cursor/parts';
import { StatusContent } from '../../../src/windows/island/StatusContent';
import type { IslandStatus } from '../../../src/windows/island/islandView';
import './demo.css';

// ------------------------------------------------------------------ timing helpers

export const FPS = 30;
export const sec = (s: number) => Math.round(s * FPS);
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
export const easeOut = Easing.bezier(0.2, 0.8, 0.2, 1);
export const easeInOut = Easing.bezier(0.45, 0, 0.2, 1);
export const flyEase = Easing.bezier(0.3, 0, 0.12, 1);

/** from → to over frames [a, b]. */
export const ramp = (f: number, a: number, b: number, from = 0, to = 1, e = easeOut) => interpolate(f, [a, b], [from, to], { ...clamp, easing: e });
/** 0 → 1 over [a, a+d], 1 → 0 over [b, b+d]. */
export const inOut = (f: number, a: number, b: number, d = 10) => Math.min(ramp(f, a, a + d), 1 - ramp(f, b, b + d));

export interface Pt {
  x: number;
  y: number;
}
export const lerpPt = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** A list of [frame, point] keys; between keys the point moves with `ease`, along an optional arc. */
export function path(keys: [number, Pt][], f: number, ease = easeInOut, arc = 0): Pt {
  if (f <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [f1, p1] = keys[i];
    const [f0, p0] = keys[i - 1];
    if (f <= f1) {
      const t = ease((f - f0) / Math.max(1, f1 - f0));
      const p = lerpPt(p0, p1, t);
      return { x: p.x, y: p.y - Math.sin(Math.PI * t) * arc };
    }
  }
  return keys[keys.length - 1][1];
}

// ------------------------------------------------------------------ the screen

/** Camera shift along one axis: drift the focus toward the centre, but never past the screen's edge. */
function cam(f: number, c: number, size: number, z: number) {
  const want = (c - f) * (1 - 1 / z);
  return Math.min(f * (z - 1), Math.max((size - f) * (1 - z), want));
}

/** The desktop is laid out at 1280×720 and shown at 150%, like a laptop at 150% scaling. */
export const SCREEN = { w: 1280, h: 720 };

export function Screen({ children, zoom = 1, focus = { x: 640, y: 360 }, blur = 0, dim = 0 }: { children: ReactNode; zoom?: number; focus?: Pt; blur?: number; dim?: number }) {
  return (
    <AbsoluteFill style={{ background: '#0B0B0E', overflow: 'hidden' }}>
      <div className="demo-screen" style={{ transform: 'scale(1.5)', filter: blur ? `blur(${blur}px)` : undefined }}>
        {/* Camera: zoom about the focus point, drifting it toward the centre as it zooms. */}
        <div
          className="demo-camera"
          style={{
            transform: `translate(${cam(focus.x, 640, 1280, zoom)}px, ${cam(focus.y, 360, 720, zoom)}px) scale(${zoom})`,
            transformOrigin: `${focus.x}px ${focus.y}px`,
          }}
        >
          {children}
        </div>
      </div>
      {dim > 0 && <AbsoluteFill style={{ background: `rgba(8,8,10,${dim})` }} />}
    </AbsoluteFill>
  );
}

/** Wallpaper: deep charcoal with slow pink and violet light, a fine dot grid and a vignette. */
export function Wallpaper({ t }: { t: number }) {
  const a = Math.sin(t / 140) * 60;
  const b = Math.cos(t / 170) * 50;
  return (
    <div className="demo-wallpaper">
      <div className="demo-wallpaper__glow demo-wallpaper__glow--pink" style={{ transform: `translate(${a}px, ${b * 0.6}px)` }} />
      <div className="demo-wallpaper__glow demo-wallpaper__glow--violet" style={{ transform: `translate(${-b}px, ${a * 0.5}px)` }} />
      <div className="demo-wallpaper__glow demo-wallpaper__glow--rose" style={{ transform: `translate(${b * 0.4}px, ${-a * 0.4}px)` }} />
      <div className="demo-wallpaper__dots" />
      <div className="demo-wallpaper__vignette" />
    </div>
  );
}

/** A generic taskbar: start, search, a few app tiles, Cue in the tray, the clock. */
export function Taskbar({ active }: { active?: 'cutline' | 'sheets' | 'mail' | 'web' }) {
  const apps: { id: string; cls: string }[] = [
    { id: 'files', cls: 'demo-tile--files' },
    { id: 'web', cls: 'demo-tile--web' },
    { id: 'mail', cls: 'demo-tile--mail' },
    { id: 'cutline', cls: 'demo-tile--cutline' },
    { id: 'sheets', cls: 'demo-tile--sheets' },
  ];
  return (
    <div className="demo-taskbar">
      <div className="demo-taskbar__center">
        <span className="demo-tile demo-tile--start">
          <i />
          <i />
          <i />
          <i />
        </span>
        <span className="demo-taskbar__search">Search</span>
        {apps.map((a) => (
          <span key={a.id} className={`demo-tile ${a.cls} ${active === a.id ? 'demo-tile--active' : ''}`} />
        ))}
      </div>
      <div className="demo-taskbar__tray">
        <span className="demo-taskbar__cue">
          <CueTriangle size={11} glow={false} />
        </span>
        <span className="demo-taskbar__clock">
          10:24
          <small>22/12/2026</small>
        </span>
      </div>
    </div>
  );
}

/** Desktop = wallpaper + taskbar + whatever windows are on it. */
export function Desktop({ t, children, active }: { t: number; children?: ReactNode; active?: 'cutline' | 'sheets' | 'mail' | 'web' }) {
  return (
    <>
      <Wallpaper t={t} />
      {children}
      <Taskbar active={active} />
    </>
  );
}

// ------------------------------------------------------------------ windows

export function AppWindow({
  x,
  y,
  w,
  h,
  title,
  icon,
  dark = false,
  children,
  style,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  title: ReactNode;
  icon: string;
  dark?: boolean;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <div className={`demo-app ${dark ? 'demo-app--dark' : ''}`} style={{ left: x, top: y, width: w, height: h, ...style }}>
      <div className="demo-app__title">
        <span className={`demo-tile demo-tile--sm ${icon}`} />
        <span className="demo-app__name">{title}</span>
        <span className="demo-app__controls">
          <i className="demo-app__min" />
          <i className="demo-app__max" />
          <i className="demo-app__close" />
        </span>
      </div>
      <div className="demo-app__body">{children}</div>
    </div>
  );
}

// ------------------------------------------------------------------ pointer, Cue cursor, ring, bubble

export function Pointer({ p, pressed = false, opacity = 1 }: { p: Pt; pressed?: boolean; opacity?: number }) {
  return (
    <div className="demo-pointer" style={{ opacity, transform: `scale(${pressed ? 0.85 : 1})`, transformOrigin: `${p.x}px ${p.y}px` }}>
      <MousePointer x={p.x - 1.6} y={p.y - 1.7} />
    </div>
  );
}

/** Click ripple under the pointer. */
export function ClickRipple({ p, f, at }: { p: Pt; f: number; at: number }) {
  const t = ramp(f, at, at + 14);
  if (f < at || t >= 1) return null;
  return <div className="demo-ripple" style={{ left: p.x, top: p.y, opacity: 1 - t, transform: `translate(-50%, -50%) scale(${0.4 + t * 1.4})` }} />;
}

const TRI = 22;
const TIP = { x: (5 / 24) * TRI, y: (3.5 / 24) * TRI };

/** Cue's triangle with its tip at `at(f)`; while it moves fast, a short fading trail follows it. */
export function CueCursor({ f, at, outline = false, opacity = 1, scale = 1 }: { f: number; at: (f: number) => Pt; outline?: boolean; opacity?: number; scale?: number }) {
  const p = at(f);
  const ghosts = [1, 2, 3, 4, 5].map((k) => ({ k, q: at(f - k * 0.6) }));
  const speed = Math.hypot(p.x - at(f - 1).x, p.y - at(f - 1).y);
  return (
    <>
      {speed > 3 &&
        ghosts.map(({ k, q }) => (
          <div key={k} className="demo-cue" style={{ left: q.x - TIP.x, top: q.y - TIP.y, opacity: opacity * 0.22 * (1 - k / 6) }}>
            <CueTriangle size={TRI} glow={false} />
          </div>
        ))}
      <div className="demo-cue" style={{ left: p.x - TIP.x, top: p.y - TIP.y, opacity, transform: `scale(${scale})`, transformOrigin: `${TIP.x}px ${TIP.y}px` }}>
        <CueTriangle size={TRI} outline={outline} />
      </div>
    </>
  );
}

/** The real target ring around a rect, with an echo that expands. */
export function Ring({ r, f, from, opacity = 1 }: { r: { x: number; y: number; w: number; h: number }; f: number; from: number; opacity?: number }) {
  const show = ramp(f, from, from + 8) * opacity;
  const echo = ((f - from) % 36) / 36;
  return (
    <>
      <div className="demo-ring" style={{ left: r.x, top: r.y, width: r.w, height: r.h, opacity: show, transform: `scale(${interpolate(show, [0, 1], [1.25, 1])})` }}>
        <TargetRing />
      </div>
      <div className="demo-ring" style={{ left: r.x, top: r.y, width: r.w, height: r.h, opacity: f > from ? show * (1 - echo) * 0.5 : 0, transform: `scale(${1 + echo * 0.35})` }}>
        <TargetRing />
      </div>
    </>
  );
}

/** Cue's real speech bubble, popping in at a point. */
export function Bubble({ text, p, show, grey = false }: { text: ReactNode; p: Pt; show: number; grey?: boolean }) {
  return (
    <div className="demo-bubble" style={{ opacity: show, transform: `translateY(${(1 - show) * 6}px) scale(${0.94 + 0.06 * show})`, transformOrigin: `${p.x}px ${p.y}px` }}>
      <CueBubble text={text as string} x={p.x} y={p.y} grey={grey} />
    </div>
  );
}

// ------------------------------------------------------------------ the island

/**
 * The real island markup and CSS (IslandShell's), with the real StatusContent inside. The card is
 * sized to its measured content as in the app; `open` grows it from the notch.
 */
export function Island({ status, open, panel }: { status: IslandStatus | null; open: number; panel?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 200, height: 36 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    // getBoundingClientRect sees the screen's 1.5× scale (and any camera zoom); undo it from offset sizes instead.
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    if (r && (w !== size.width || h !== size.height)) setSize({ width: w, height: h });
  });
  const layout = panel ? 'panel' : status && open > 0 ? 'status' : 'idle';
  const width = interpolate(open, [0, 1], [30, size.width]);
  const height = interpolate(open, [0, 1], [10, size.height]);
  return (
    <div className={`island island-theme island--${layout} demo-island`}>
      <div className="island__pill" style={{ width, height, borderRadius: interpolate(open, [0, 1], [999, 20]) }}>
        <span className="island__mark" aria-hidden="true" style={{ opacity: 1 - open }}>
          <CueTriangle size={7} glow={false} />
        </span>
        <div ref={ref} className="island__measure" style={{ opacity: ramp(open, 0.5, 1, 0, 1) }}>
          {status && <StatusContent key={status.kind} status={status} />}
        </div>
      </div>
      {panel}
    </div>
  );
}

// ------------------------------------------------------------------ type and keys

export function Keycaps({ keys, held, show, label, trailing }: { keys: string[]; held: boolean; show: number; label?: string; trailing?: string }) {
  return (
    <div className="demo-keys" style={{ opacity: show, transform: `translate(-50%, ${(1 - show) * 10}px)` }}>
      {label && <span className="demo-keys__label">{label}</span>}
      {keys.map((k, i) => (
        <span key={i} className="demo-keys__group">
          {i > 0 && <span className="demo-keys__plus">+</span>}
          <span className={`demo-key ${held ? 'demo-key--held' : ''}`}>{k}</span>
        </span>
      ))}
      {trailing && <span className="demo-keys__label">{trailing}</span>}
    </div>
  );
}

/** Kicker + headline on the left of the screen, words rising in one after another. */
export function Headline({ f, kicker, lines, at = 0, out }: { f: number; kicker?: string; lines: string[]; at?: number; out?: number }) {
  const gone = out !== undefined ? ramp(f, out, out + 12) : 0;
  let n = 0;
  return (
    <div className="demo-headline" style={{ opacity: 1 - gone, transform: `translateY(${-gone * 10}px)` }}>
      {kicker && (
        <div className="demo-headline__kicker" style={{ opacity: ramp(f, at, at + 12) }}>
          {kicker}
        </div>
      )}
      {lines.map((line, li) => (
        <div key={li} className="demo-headline__line">
          {line.split(' ').map((w, wi) => {
            const s = at + 6 + n++ * 3;
            const v = ramp(f, s, s + 14);
            return (
              <span key={wi} className="demo-headline__word" style={{ opacity: v, transform: `translateY(${(1 - v) * 18}px)`, filter: `blur(${(1 - v) * 6}px)` }}>
                {w}&nbsp;
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function Typed({ text, f, from, cps = 18, caret = true }: { text: string; f: number; from: number; cps?: number; caret?: boolean }) {
  const n = Math.max(0, Math.min(text.length, Math.floor(((f - from) / FPS) * cps)));
  const typing = n < text.length && f >= from;
  return (
    <>
      {text.slice(0, n)}
      {caret && (typing || Math.floor(f / 15) % 2 === 0) && f >= from && <span className="demo-caret" />}
    </>
  );
}
