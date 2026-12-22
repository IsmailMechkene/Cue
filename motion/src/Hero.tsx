import type { CSSProperties, ReactNode } from 'react';
import { AbsoluteFill, Easing, interpolate, interpolateColors, useCurrentFrame } from 'remotion';
import { ACCENT, FONT, LOGO_PATHS, T, TRIANGLE_PATH, WORDMARK_PATH } from './brand';

/**
 * README hero: a Settings-like window, the user holds Ctrl + Alt and asks, Cue's triangle flies
 * to the Dark mode toggle and rings it, the user clicks, the window turns dark, then the logo.
 * 1280×720 at 30 fps; the GIF is rendered at half the frame rate and 800 px wide.
 */
export const HERO_FRAMES = 330;

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const ease = Easing.bezier(0.2, 0.8, 0.2, 1);
const ramp = (f: number, a: number, b: number, from = 0, to = 1, e = ease) =>
  interpolate(f, [a, b], [from, to], { ...clamp, easing: e });
/** 0 → 1 over [a, a+d] and back to 0 over [b, b+d]. */
const window01 = (f: number, a: number, b: number, d = 8) => Math.min(ramp(f, a, a + d), 1 - ramp(f, b, b + d));

// Geometry (frame pixels).
const WIN = { x: 240, y: 130, w: 800, h: 430 };
const SIDE_W = 200;
const CONTENT_X = WIN.x + SIDE_W + 36;
const CONTENT_R = WIN.x + WIN.w - 36;
const ROW = { top: 250, h: 62, gap: 8 };
const TOGGLE = { x: CONTENT_R - 20 - 46, y: ROW.top + 2 * (ROW.h + ROW.gap) + 18, w: 46, h: 26 };
const POINTER_REST = { x: 620, y: 330 };
const POINTER_ON_TOGGLE = { x: TOGGLE.x + 20, y: TOGGLE.y + 10 };
const TRI_SIZE = 34;
const TRI_TIP = { x: (5 / 24) * TRI_SIZE, y: (3.5 / 24) * TRI_SIZE };
const TRI_TARGET = { x: TOGGLE.x + TOGGLE.w + 6, y: TOGGLE.y + TOGGLE.h + 6 };
const TRI_BESIDE = { x: 30, y: 26 };

// Timeline (frames at 30 fps).
const K = {
  pointerIn: [8, 34],
  keysIn: 36,
  listen: 46,
  typeStart: 56,
  typeEnd: 96,
  think: 100,
  fly: [126, 152],
  speak: 150,
  pointerMove: [194, 216],
  click: 218,
  dark: [222, 246],
  islandIdle: 226,
  outro: 252,
  logoIn: 258,
  end: 318,
} as const;

const QUESTION = 'How do I turn on dark mode?';
const ANSWER = 'Turn on Dark mode, right here.';

export function Hero() {
  const f = useCurrentFrame();

  const dark = ramp(f, K.dark[0], K.dark[1]);
  const theme = (k: keyof typeof T.light) => interpolateColors(dark, [0, 1], [T.light[k], T.dark[k]]);

  // Pointer path.
  const enter = ramp(f, K.pointerIn[0], K.pointerIn[1]);
  const toToggle = ramp(f, K.pointerMove[0], K.pointerMove[1], 0, 1, Easing.bezier(0.45, 0, 0.2, 1));
  const pointer = {
    x: interpolate(enter, [0, 1], [760, POINTER_REST.x]) + toToggle * (POINTER_ON_TOGGLE.x - POINTER_REST.x),
    y: interpolate(enter, [0, 1], [640, POINTER_REST.y]) + toToggle * (POINTER_ON_TOGGLE.y - POINTER_REST.y),
  };
  const pressed = f >= K.click && f < K.click + 5;

  // Cue triangle: beside the pointer, then a curved flight to the toggle.
  const flyT = ramp(f, K.fly[0], K.fly[1], 0, 1, Easing.bezier(0.3, 0, 0.15, 1));
  const besideTip = { x: POINTER_REST.x + TRI_BESIDE.x, y: POINTER_REST.y + TRI_BESIDE.y };
  const bob = f < K.fly[0] ? Math.sin(f / 9) * 2 : 0;
  const tip = {
    x: interpolate(flyT, [0, 1], [besideTip.x, TRI_TARGET.x]),
    y: interpolate(flyT, [0, 1], [besideTip.y, TRI_TARGET.y]) - Math.sin(Math.PI * flyT) * 70 + bob,
  };
  const triOpacity = Math.min(ramp(f, 14, 26), 1 - ramp(f, K.click + 6, K.click + 18));
  const thinking = f >= K.think && f < K.fly[0];
  const triScale = f >= K.speak && f < K.click ? 1 + 0.07 * Math.max(0, Math.sin((f - K.speak) / 4)) : 1;

  const toggleOn = ramp(f, K.click + 2, K.click + 10);
  const ringOpacity = window01(f, K.fly[1] - 4, K.click + 2, 8);
  const bubble = window01(f, K.speak + 4, K.click, 8);

  const scene = 1 - ramp(f, K.outro, K.outro + 12);
  const sceneIn = ramp(f, 0, 12);

  return (
    <AbsoluteFill style={{ background: T.stage, fontFamily: FONT, overflow: 'hidden' }}>
      <DotGrid />

      <div style={{ position: 'absolute', inset: 0, opacity: Math.min(scene, sceneIn) }}>
        {/* The app window */}
        <div
          style={{
            position: 'absolute',
            left: WIN.x,
            top: WIN.y,
            width: WIN.w,
            height: WIN.h,
            borderRadius: 12,
            background: theme('card'),
            boxShadow: `0 30px 80px -10px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,${0.06 + 0.1 * dark})`,
            overflow: 'hidden',
            transform: `scale(${interpolate(sceneIn, [0, 1], [0.97, 1])})`,
          }}
        >
          <div style={{ height: 40, display: 'flex', alignItems: 'center', padding: '0 16px', borderBottom: `1px solid ${theme('line')}`, color: theme('ink2'), fontSize: 13, fontWeight: 500 }}>
            Settings
          </div>
          <div style={{ position: 'absolute', top: 41, left: 0, bottom: 0, width: SIDE_W, background: theme('side'), padding: '18px 12px' }}>
            {['System', 'Bluetooth & devices', 'Network', 'Personalisation', 'Apps', 'Accounts'].map((label) => {
              const active = label === 'Personalisation';
              return (
                <div
                  key={label}
                  style={{
                    height: 34,
                    display: 'flex',
                    alignItems: 'center',
                    padding: '0 12px',
                    borderRadius: 7,
                    marginBottom: 4,
                    fontSize: 14,
                    fontWeight: active ? 600 : 400,
                    color: theme('ink'),
                    background: active ? theme('card') : 'transparent',
                  }}
                >
                  {label}
                </div>
              );
            })}
          </div>
          <div style={{ position: 'absolute', left: CONTENT_X - WIN.x, top: 64, fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em', color: theme('ink') }}>
            Personalisation
          </div>
          {[
            { title: 'Background', sub: 'Picture, solid colour, slideshow' },
            { title: 'Colours', sub: 'Accent colour, title bars' },
            { title: 'Dark mode', sub: 'Use dark colours in apps and Windows' },
            { title: 'Transparency effects', sub: 'Windows and surfaces look translucent' },
          ].map((row, i) => (
            <div
              key={row.title}
              style={{
                position: 'absolute',
                left: CONTENT_X - WIN.x,
                width: CONTENT_R - CONTENT_X,
                top: ROW.top - WIN.y + i * (ROW.h + ROW.gap),
                height: ROW.h,
                borderRadius: 10,
                background: theme('bg'),
                padding: '0 20px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
              }}
            >
              <div style={{ fontSize: 15, fontWeight: 500, color: theme('ink') }}>{row.title}</div>
              <div style={{ fontSize: 12.5, color: theme('ink2'), marginTop: 3 }}>{row.sub}</div>
              {i === 3 && <Toggle on={1} theme={theme} style={{ position: 'absolute', right: 20, top: 18 }} />}
              {i < 2 && <Chevron color={theme('ink2')} />}
            </div>
          ))}
          <Toggle on={toggleOn} theme={theme} style={{ position: 'absolute', left: TOGGLE.x - WIN.x, top: TOGGLE.y - WIN.y }} />
        </div>

        {/* Target ring around the toggle, with an echo that expands */}
        <div
          style={{
            position: 'absolute',
            left: TOGGLE.x - 6,
            top: TOGGLE.y - 6,
            width: TOGGLE.w + 12,
            height: TOGGLE.h + 12,
            borderRadius: 19,
            border: `2px solid ${ACCENT}`,
            boxShadow: '0 0 14px rgba(214,36,90,0.55)',
            opacity: ringOpacity,
          }}
        />
        {[0, 1].map((n) => {
          const p = ((f - K.fly[1] - n * 15) % 30) / 30;
          const show = f > K.fly[1] + n * 15 && f < K.click;
          return (
            <div
              key={n}
              style={{
                position: 'absolute',
                left: TOGGLE.x - 6,
                top: TOGGLE.y - 6,
                width: TOGGLE.w + 12,
                height: TOGGLE.h + 12,
                borderRadius: 19,
                border: `2px solid ${ACCENT}`,
                opacity: show ? (1 - p) * 0.6 * ringOpacity : 0,
                transform: `scale(${1 + p * 0.45})`,
              }}
            />
          );
        })}

        {/* Grey speech bubble beside the cursor */}
        <div
          style={{
            position: 'absolute',
            left: TRI_TARGET.x + 26,
            top: TRI_TARGET.y + 24,
            padding: '10px 16px',
            borderRadius: '4px 16px 16px 16px',
            background: T.overlaySurface,
            color: '#fff',
            fontSize: 15,
            fontWeight: 500,
            whiteSpace: 'nowrap',
            boxShadow: '0 10px 30px rgba(0,0,0,0.35)',
            opacity: bubble,
            transform: `translateY(${(1 - bubble) * 6}px) scale(${0.96 + 0.04 * bubble})`,
            transformOrigin: 'top left',
          }}
        >
          Turn on <b style={{ fontWeight: 700 }}>Dark mode</b>
        </div>

        {/* Cue cursor */}
        <svg
          width={TRI_SIZE}
          height={TRI_SIZE}
          viewBox="0 0 24 24"
          style={{
            position: 'absolute',
            left: tip.x - TRI_TIP.x,
            top: tip.y - TRI_TIP.y,
            opacity: triOpacity,
            transform: `scale(${triScale})`,
            transformOrigin: `${TRI_TIP.x}px ${TRI_TIP.y}px`,
            filter: 'drop-shadow(0 0 7px rgba(214,36,90,0.7))',
            overflow: 'visible',
          }}
        >
          {thinking ? (
            <>
              <path d={TRIANGLE_PATH} fill={ACCENT} fillOpacity={0.18 + 0.12 * Math.sin(f / 4)} />
              <path d={TRIANGLE_PATH} fill="none" stroke={ACCENT} strokeOpacity={0.3} strokeWidth={2.2} strokeLinejoin="round" />
              <path d={TRIANGLE_PATH} pathLength={100} fill="none" stroke={ACCENT} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" strokeDasharray="30 70" strokeDashoffset={-(f - K.think) * 4.5} />
            </>
          ) : (
            <path d={TRIANGLE_PATH} fill={ACCENT} stroke={ACCENT} strokeWidth={2.4} strokeLinejoin="round" />
          )}
        </svg>

        {/* System pointer */}
        <svg
          width={25}
          height={33}
          viewBox="0 0 22 28"
          style={{ position: 'absolute', left: pointer.x - 2.3, top: pointer.y - 2.3, opacity: ramp(f, 8, 16), transform: `scale(${pressed ? 0.86 : 1})`, transformOrigin: '2px 2px' }}
        >
          <path d="M2 2v20l5.2-4.8 3.4 7.8 3.6-1.6-3.4-7.6H18Z" fill="#000" stroke="#fff" strokeWidth={1.8} strokeLinejoin="round" />
        </svg>

        <Island f={f} />
        <Keys f={f} />
      </div>

      <Outro f={f} />
    </AbsoluteFill>
  );
}

function DotGrid() {
  return (
    <AbsoluteFill
      style={{
        backgroundImage: 'radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1.2px)',
        backgroundSize: '16px 16px',
      }}
    />
  );
}

function Toggle({ on, theme, style }: { on: number; theme: (k: keyof typeof T.light) => string; style: CSSProperties }) {
  return (
    <div style={{ ...style, width: 46, height: 26, borderRadius: 13, background: interpolateColors(on, [0, 1], [theme('fill'), ACCENT]) }}>
      <div style={{ position: 'absolute', top: 3, left: 3 + on * 20, width: 20, height: 20, borderRadius: 10, background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.3)' }} />
    </div>
  );
}

function Chevron({ color }: { color: string }) {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" style={{ position: 'absolute', right: 22, top: 23 }}>
      <path d="M9 6l6 6-6 6" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The island at the top centre: idle notch → listening → thinking → pointing → idle. */
function Island({ f }: { f: number }) {
  const open = Math.min(ramp(f, K.listen, K.listen + 10, 0, 1, Easing.bezier(0.3, 1.4, 0.5, 1)), 1 - ramp(f, K.islandIdle, K.islandIdle + 10));
  const width = interpolate(open, [0, 1], [130, 540]);
  const height = interpolate(open, [0, 1], [34, 68]);
  const state = f < K.think ? 'listen' : f < K.speak ? 'think' : 'speak';
  const colour = state === 'listen' ? T.listen : state === 'think' ? T.think : T.speak;
  const label = state === 'listen' ? 'Listening' : state === 'think' ? 'Thinking' : 'Pointing';
  const typed = QUESTION.slice(0, Math.round(interpolate(f, [K.typeStart, K.typeEnd], [0, QUESTION.length], clamp)));
  const text = state === 'speak' ? ANSWER : typed;
  const content = ramp(f, K.listen + 4, K.listen + 12) * (1 - ramp(f, K.islandIdle - 4, K.islandIdle + 2));

  let indicator: ReactNode;
  if (state === 'think') {
    indicator = (
      <svg width={24} height={24} viewBox="0 0 24 24">
        <path d={TRIANGLE_PATH} fill="none" stroke={colour} strokeOpacity={0.3} strokeWidth={2} strokeLinejoin="round" />
        <path d={TRIANGLE_PATH} pathLength={100} fill="none" stroke={colour} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="30 70" strokeDashoffset={-f * 4.5} />
      </svg>
    );
  } else {
    indicator = (
      <div style={{ display: 'flex', alignItems: 'center', gap: 3, height: 24 }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} style={{ width: 3.5, borderRadius: 2, background: colour, height: 5 + 15 * Math.abs(Math.sin(f * (state === 'listen' ? 0.33 : 0.22) + i * 1.3)) }} />
        ))}
      </div>
    );
  }

  return (
    <div
      style={{
        position: 'absolute',
        left: 640 - width / 2,
        top: 16,
        width,
        height,
        borderRadius: interpolate(open, [0, 1], [17, 22]),
        background: T.islandBg,
        boxShadow: `0 0 0 1px ${T.islandLine}, 0 16px 40px rgba(0,0,0,0.5)`,
        overflow: 'hidden',
      }}
    >
      {/* Idle: Cue's small triangle in the notch */}
      <svg width={14} height={14} viewBox="0 0 24 24" style={{ position: 'absolute', left: width / 2 - 7, top: height / 2 - 7, opacity: 1 - open }}>
        <path d={TRIANGLE_PATH} fill={ACCENT} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', gap: 16, padding: '0 22px', opacity: content }}>
        <div style={{ width: 28, display: 'flex', justifyContent: 'center', filter: `drop-shadow(0 0 6px ${colour})` }}>{indicator}</div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 11.5, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: colour }}>{label}</div>
          <div style={{ fontSize: 18, fontWeight: 500, color: '#fff', marginTop: 2, whiteSpace: 'nowrap' }}>
            {text}
            {state === 'listen' && f < K.typeEnd + 4 && <span style={{ opacity: Math.floor(f / 8) % 2 ? 0.2 : 0.9 }}>|</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Ctrl + Alt keycaps at the bottom, held while the user asks. */
function Keys({ f }: { f: number }) {
  const show = window01(f, K.keysIn, K.think + 6, 8);
  const held = f >= K.listen - 4 && f < K.think;
  const cap = (label: string) => (
    <div
      style={{
        minWidth: 64,
        height: 44,
        padding: '0 14px',
        borderRadius: 9,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: held ? '#2C2C2F' : '#3A3A3C',
        color: '#fff',
        fontSize: 16,
        fontWeight: 600,
        boxShadow: held ? `0 1px 0 #111, 0 0 0 1.5px ${T.listen}` : '0 4px 0 #111',
        transform: `translateY(${held ? 3 : 0}px)`,
      }}
    >
      {label}
    </div>
  );
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 618, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10, opacity: show, color: T.overlayInk2, fontSize: 15 }}>
      <span style={{ marginRight: 6 }}>Hold</span>
      {cap('Ctrl')}
      <span>+</span>
      {cap('Alt')}
      <span style={{ marginLeft: 6 }}>and ask</span>
    </div>
  );
}

/** Logo mark: the ring fades in, the pointer flies into it, then the wordmark and tagline. */
function Outro({ f }: { f: number }) {
  const out = 1 - ramp(f, K.end, HERO_FRAMES - 2);
  const ring = ramp(f, K.logoIn, K.logoIn + 14) * out;
  const fly = ramp(f, K.logoIn + 4, K.logoIn + 22, 0, 1, Easing.bezier(0.3, 0, 0.1, 1.15));
  const word = ramp(f, K.logoIn + 12, K.logoIn + 26) * out;
  const tag = ramp(f, K.logoIn + 22, K.logoIn + 36) * out;
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
      {/* The official white horizontal lockup (assets/logo/cue-horizontal-white.svg), animated in place. */}
      <svg width={460} height={208} viewBox="0 0 567 256" style={{ overflow: 'visible', transform: `scale(${interpolate(ring, [0, 1], [0.94, 1])})` }}>
        <path d={LOGO_PATHS.ring} fill="#fff" opacity={ring} />
        <path d={LOGO_PATHS.pointer} fill="#fff" opacity={Math.min(fly * 2, 1) * out} transform={`translate(${(1 - fly) * 90} ${(1 - fly) * 90})`} />
        <path d={WORDMARK_PATH} fill="#fff" opacity={word} transform={`translate(${(1 - word) * -14} 0)`} />
      </svg>
      <div style={{ marginTop: 18, fontSize: 28, fontWeight: 500, color: T.overlayInk2, letterSpacing: '-0.01em', opacity: tag, transform: `translateY(${(1 - tag) * 8}px)` }}>
        A second cursor that shows you where to click.
      </div>
    </AbsoluteFill>
  );
}
