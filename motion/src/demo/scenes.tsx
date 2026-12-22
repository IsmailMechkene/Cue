import { useLayoutEffect, type ReactNode } from 'react';
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame } from 'remotion';
import { CueTriangle } from '../../../src/components/icons/CueTriangle';
import { GuideStepBubble } from '../../../src/windows/guide/GuideStepBubble';
import { ConfirmBanner } from '../../../src/windows/guide/ConfirmBanner';
import { IslandPanel } from '../../../src/windows/island/IslandPanel';
import { MainWindow } from '../../../src/windows/main/MainWindow';
import { DEFAULT_SETTINGS } from '../../../src/constants/settings';
import type { IslandStatus } from '../../../src/windows/island/islandView';
import { LOGO_PATHS, WORDMARK_PATH } from '../brand';
import { CUT, Cutline, Mail, SHEET, Sheets, WEB, WIN, Web, center, tipFor, type Rect } from './apps';
import {
  Bubble,
  ClickRipple,
  CueCursor,
  Desktop,
  FPS,
  Headline,
  Island,
  Keycaps,
  Pointer,
  Ring,
  Screen,
  easeInOut,
  flyEase,
  inOut,
  path,
  ramp,
  type Pt,
} from './kit';
import { useMeterLevels } from './sync';

const noop = () => {};

/** A sound effect at a local frame. */
export function Sfx({ at, name, volume = 0.5 }: { at: number; name: string; volume?: number }) {
  return (
    <Sequence from={at} layout="none">
      <Audio src={staticFile(`sfx/${name}.mp3`)} volume={volume} />
    </Sequence>
  );
}

/** Content laid out in screen px but drawn above the camera (headlines, key hints). */
function Overlay({ children }: { children: ReactNode }) {
  return <div className="demo-screen demo-overlay" style={{ transform: 'scale(1.5)', pointerEvents: 'none' }}>{children}</div>;
}

const pressedAt = (f: number, at: number) => f >= at && f < at + 5;

// ================================================================== 1. Hook

export function S1Hook({ t }: { t: number }) {
  const f = useCurrentFrame();
  const p = path(
    [
      [0, { x: 760, y: 430 }],
      [24, { x: 432, y: 112 }],
      [40, { x: 536, y: 114 }],
      [54, { x: 590, y: 112 }],
      [70, { x: 642, y: 116 }],
      [92, { x: 700, y: 300 }],
      [116, { x: 1010, y: 420 }],
      [140, { x: 905, y: 168 }],
      [166, { x: 820, y: 262 }],
    ],
    f,
  );
  return (
    <>
      <Screen zoom={interpolate(f, [0, 180], [1, 1.05])} focus={{ x: 820, y: 300 }}>
        <Desktop t={t} active="cutline">
          <Cutline playhead={0.32 + f * 0.0004} />
        </Desktop>
        <Pointer p={p} />
      </Screen>
      <Overlay>
        <Headline f={f} lines={['You know what', 'you want to do.']} at={14} out={72} />
        <Headline f={f} lines={['Just not', 'where to click.']} at={80} />
      </Overlay>
    </>
  );
}

// ================================================================== 2. Reveal

export function S2Reveal({ t }: { t: number }) {
  const f = useCurrentFrame();
  const pop = spring({ frame: f - 8, fps: FPS, config: { damping: 11, stiffness: 140 } });
  const blur = ramp(f, 0, 16, 0, 7);
  const leave = ramp(f, 132, 150);
  const burst = ramp(f, 8, 34);
  return (
    <>
      <Screen zoom={interpolate(f, [0, 150], [1.05, 1.22])} focus={{ x: 820, y: 262 }} blur={blur * (1 - leave)} dim={0.55 * ramp(f, 0, 16) * (1 - leave)}>
        <Desktop t={t} active="cutline">
          <Cutline playhead={0.39} />
        </Desktop>
        <Pointer p={{ x: 820, y: 262 }} opacity={1 - ramp(f, 4, 12)} />
      </Screen>
      <AbsoluteFill style={{ opacity: 1 - leave }}>
        {/* Pointer and Cue side by side, large */}
        <svg width={54} height={70} viewBox="0 0 22 28" style={{ position: 'absolute', left: 560, top: 430 }}>
          <path d="M2 2v20l5.2-4.8 3.4 7.8 3.6-1.6-3.4-7.6H18Z" fill="#000" stroke="#fff" strokeWidth={1.6} strokeLinejoin="round" />
        </svg>
        <div style={{ position: 'absolute', left: 626, top: 486, width: 110, height: 110, transform: `scale(${pop})`, transformOrigin: '23px 16px' }}>
          <CueTriangle size={110} />
        </div>
        <div style={{ position: 'absolute', left: 600, top: 480, width: 120, height: 120, borderRadius: '50%', border: '2px solid rgba(255,122,160,0.8)', opacity: (1 - burst) * (f > 8 ? 1 : 0), transform: `scale(${0.4 + burst * 1.8})` }} />
        <div style={{ position: 'absolute', left: 800, top: 438, fontFamily: 'Geist', color: '#fff' }}>
          <div style={{ fontSize: 112, fontWeight: 700, letterSpacing: '-0.045em', lineHeight: 1, opacity: ramp(f, 10, 24), transform: `translateX(${(1 - ramp(f, 10, 24)) * -16}px)` }}>Meet Cue.</div>
          <div style={{ marginTop: 22, fontSize: 34, fontWeight: 500, color: '#C7C7CC', letterSpacing: '-0.01em', opacity: ramp(f, 36, 52), transform: `translateY(${(1 - ramp(f, 36, 52)) * 10}px)` }}>
            A second cursor that shows you where to click.
          </div>
        </div>
      </AbsoluteFill>
      <Sfx at={6} name="shimmer" volume={0.35} />
      <Sfx at={8} name="pop" volume={0.45} />
    </>
  );
}

// ================================================================== 3. Ask by voice

export function S3Ask({ t }: { t: number }) {
  const f = useCurrentFrame();
  const Q = 'How do I export this video?';
  const rest = { x: 700, y: 282 };
  const exportC = center(CUT.export);
  const pointer = path([[262, rest], [296, exportC]], f);
  const beside = (g: number): Pt => ({ x: rest.x + 24, y: rest.y + 21 + (g < 200 ? Math.sin(g / 9) * 1.6 : 0) });
  const cueAt = (g: number) => (g < 200 ? beside(g) : path([[200, beside(200)], [228, tipFor(CUT.export)]], g, flyEase, 46));
  const typedN = Math.max(0, Math.min(Q.length, Math.floor((f - 40) * 0.5)));
  const status: IslandStatus =
    f < 118
      ? { kind: 'listening', label: 'Listening', text: typedN > 0 ? Q.slice(0, typedN) : undefined }
      : f < 200
        ? { kind: 'thinking', label: 'Looking at Cutline', text: Q, busy: true }
        : { kind: 'pointing', label: 'Pointing', text: Q };
  useMeterLevels(f < 118);
  const zoom = 1 + 0.28 * ramp(f, 196, 240, 0, 1, easeInOut) - 0.28 * ramp(f, 318, 360, 0, 1, easeInOut);
  const look = inOut(f, 120, 196, 12);
  return (
    <>
      <Screen zoom={zoom} focus={{ x: 1060, y: 60 }}>
        <Desktop t={t} active="cutline">
          <Cutline playhead={0.4} exportPressed={pressedAt(f, 298)} dialog={ramp(f, 304, 316)} />
          {/* "Looking at the app": a soft accent edge around the window under the pointer */}
          <div style={{ position: 'absolute', left: WIN.x - 3, top: WIN.y - 3, width: WIN.w + 6, height: WIN.h + 6, borderRadius: 12, border: '2px solid rgba(255,122,160,0.75)', boxShadow: '0 0 30px rgba(214,36,90,0.45)', opacity: look * (0.65 + 0.35 * Math.sin(f / 5)) }} />
        </Desktop>
        <Ring r={pad(CUT.export)} f={f} from={226} opacity={1 - ramp(f, 298, 306)} />
        <Bubble text="Click Export" p={{ x: tipFor(CUT.export).x + 14, y: tipFor(CUT.export).y + 12 }} show={inOut(f, 232, 296, 8)} />
        <CueCursor f={f} at={cueAt} outline={f >= 118 && f < 200} opacity={ramp(f, 4, 14) * (1 - ramp(f, 300, 312))} />
        <Pointer p={pointer} pressed={pressedAt(f, 298)} />
        <ClickRipple p={exportC} f={f} at={298} />
        <Island status={status} open={ramp(f, 30, 40) * (1 - ramp(f, 318, 328))} />
      </Screen>
      <Overlay>
        <Headline f={f} kicker="Ask" lines={['Hold Ctrl + Alt.', 'Just ask.']} at={12} out={190} />
        <Keycaps keys={['Ctrl', 'Alt']} held={f >= 25 && f < 118} show={inOut(f, 12, 114, 10)} label="Hold" />
      </Overlay>
      <Sfx at={25} name="keys" volume={0.5} />
      <Sfx at={200} name="whoosh" volume={0.4} />
      <Sfx at={226} name="ring" volume={0.35} />
      <Sfx at={298} name="click" volume={0.6} />
    </>
  );
}

const pad = (r: Rect, d = 0): Rect => ({ x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d });

// ================================================================== 4. Guide

export function S4Guide({ t }: { t: number }) {
  const f = useCurrentFrame();
  const T = [SHEET.insertTab, SHEET.chartBtn, SHEET.columnOpt];
  const clicks = [74, 150, 218];
  const start = { x: 700, y: 330 };
  const cueAt = (g: number) =>
    path(
      [
        [4, start],
        [24, tipFor(T[0])],
        [88, tipFor(T[0])],
        [110, tipFor(T[1])],
        [162, tipFor(T[1])],
        [182, tipFor(T[2])],
      ],
      g,
      flyEase,
      30,
    );
  const pointer = path(
    [
      [0, { x: 640, y: 430 }],
      [36, { x: 640, y: 430 }],
      [70, center(T[0])],
      [118, center(T[0])],
      [146, center(T[1])],
      [190, center(T[1])],
      [214, center(T[2])],
    ],
    f,
  );
  const step = f < clicks[0] ? 0 : f < clicks[1] ? 1 : f < clicks[2] ? 2 : 3;
  const checking = (f >= clicks[0] && f < 88) || (f >= clicks[1] && f < 162);
  const bubbleShow = [inOut(f, 24, clicks[0], 6), inOut(f, 112, clicks[1], 6), inOut(f, 184, clicks[2], 6)];
  const status: IslandStatus = { kind: 'guide', label: 'Guide', text: 'Add a chart of this data', step: { index: Math.min(step, 3), total: 3 }, busy: checking };
  const zoom = 1 + 0.14 * ramp(f, 0, 40, 0, 1, easeInOut) - 0.14 * ramp(f, 222, 254, 0, 1, easeInOut);
  const texts = ['Open the Insert tab', 'Click Chart', 'Choose Column'];
  return (
    <>
      <Screen zoom={zoom} focus={{ x: 700, y: 80 }}>
        <Desktop t={t} active="sheets">
          <Sheets
            tab={f >= clicks[0] ? 'Insert' : 'Home'}
            selected
            chartMenu={ramp(f, clicks[1], clicks[1] + 8) * (1 - ramp(f, clicks[2] + 2, clicks[2] + 8))}
            chart={ramp(f, clicks[2] + 4, clicks[2] + 50, 0, 1, (x) => x)}
            pressed={pressedAt(f, clicks[0]) ? 'insert' : pressedAt(f, clicks[1]) ? 'chart' : pressedAt(f, clicks[2]) ? 'column' : undefined}
          />
        </Desktop>
        {T.map((r, i) => (
          <Ring key={i} r={pad(r, 1)} f={f} from={[22, 108, 180][i]} opacity={1 - ramp(f, clicks[i], clicks[i] + 6)} />
        ))}
        {T.map((r, i) =>
          bubbleShow[i] > 0 ? (
            <div key={i} style={{ position: 'absolute', left: tipFor(r).x + 12, top: tipFor(r).y + 10, zIndex: 29, opacity: bubbleShow[i], transform: `translateY(${(1 - bubbleShow[i]) * 6}px)` }}>
              <GuideStepBubble step={i + 1} total={3} text={texts[i]} checking={false} onNext={noop} onStop={noop} />
            </div>
          ) : null,
        )}
        <CueCursor f={f} at={cueAt} outline={checking} opacity={ramp(f, 2, 10) * (1 - ramp(f, 224, 236))} />
        <Pointer p={pointer} pressed={clicks.some((c) => pressedAt(f, c))} />
        {clicks.map((c, i) => (
          <ClickRipple key={c} p={center(T[i])} f={f} at={c} />
        ))}
        <Island status={status} open={ramp(f, 0, 10) * (1 - ramp(f, 262, 272))} />
      </Screen>
      <Overlay>
        <Headline f={f} kicker="Guides" lines={['Bigger tasks,', 'one step', 'at a time.']} at={10} />
      </Overlay>
      <Sfx at={6} name="whoosh" volume={0.3} />
      {clicks.map((c) => (
        <Sfx key={c} at={c} name="click" volume={0.55} />
      ))}
      <Sfx at={90} name="whoosh" volume={0.25} />
      <Sfx at={164} name="whoosh" volume={0.25} />
      <Sfx at={222} name="pop" volume={0.4} />
    </>
  );
}

// ================================================================== 5. Type or dictate

const DICTATED = "Hi Sam, the summer trip video is ready. I'll send it over tonight!";

function AskPanel({ open, draft }: { open: number; draft: string }) {
  // The input is controlled by AskTab's own state: write the typed text after React's commit.
  useLayoutEffect(() => {
    const el = document.querySelector<HTMLInputElement>('.demo-ask .island-input');
    if (el) el.value = draft;
    const send = document.querySelector<HTMLButtonElement>('.demo-ask .island-ask__send');
    if (send) send.disabled = !draft;
  });
  if (open <= 0) return null;
  return (
    <div className="island island-theme island--panel demo-island demo-ask">
      <div className="island__panel" style={{ opacity: open, transform: `translateX(-50%) scale(${0.86 + 0.14 * open})`, transformOrigin: 'top center' }}>
        <IslandPanel
          tab="ask"
          onTab={noop}
          section="talk"
          onSection={noop}
          chat={{ id: 'demo', app: '', turns: [] }}
          history={[]}
          settings={DEFAULT_SETTINGS}
          paused={false}
          onPause={noop}
        />
      </div>
    </div>
  );
}

export function S5Type({ t }: { t: number }) {
  const f = useCurrentFrame();
  const q = 'How do I add a signature?';
  const draft = q.slice(0, Math.max(0, Math.min(q.length, Math.floor((f - 70) * 0.75))));
  const n = Math.max(0, Math.min(DICTATED.length, Math.floor((f - 132) * 0.72)));
  const said = DICTATED.slice(0, n);
  const status: IslandStatus = { kind: 'dictating', label: 'Dictating', text: said ? (said.length > 46 ? '…' + said.slice(-45) : said) : undefined };
  useMeterLevels(f > 100 && f < 205, 0.38);
  const panel = ramp(f, 62, 70) * (1 - ramp(f, 100, 108));
  return (
    <>
      <Screen>
        <Desktop t={t} active="mail">
          <Mail
            body={
              <>
                {said}
                {f > 104 && (n < DICTATED.length || Math.floor(f / 15) % 2 === 0) && <span className="demo-caret" />}
              </>
            }
          />
        </Desktop>
        <Island status={f > 96 ? status : null} open={ramp(f, 100, 108) * (1 - ramp(f, 210, 218))} />
        <AskPanel open={panel} draft={draft} />
      </Screen>
      <Overlay>
        <Headline f={f} kicker="Type or talk" lines={['Tap Ctrl twice', 'to type.']} at={10} out={92} />
        <Headline f={f} kicker="Dictate" lines={['Hold Ctrl + Win.', 'Talk into any', 'text box.']} at={100} />
        <Keycaps keys={['Ctrl', 'Ctrl']} held={pressedAt(f, 46) || pressedAt(f, 56)} show={inOut(f, 30, 76, 8)} label="Tap" />
        <Keycaps keys={['Ctrl', 'Win']} held={f >= 92 && f < 206} show={inOut(f, 84, 206, 8)} label="Hold" />
      </Overlay>
      <Sfx at={46} name="keys" volume={0.35} />
      <Sfx at={56} name="keys" volume={0.35} />
      <Sfx at={62} name="pop" volume={0.35} />
      <Sfx at={64} name="type" volume={0.28} />
      <Sfx at={92} name="keys" volume={0.45} />
    </>
  );
}

// ================================================================== 6. Privacy and control

export function S6Privacy({ t }: { t: number }) {
  const f = useCurrentFrame();
  const swap = ramp(f, 222, 238);
  const scan = interpolate(f, [76, 150], [0, 1.15], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const redact = ramp(f, 86, 150);
  const del = SHEET.deleteItem;
  const cueAt = (g: number) => path([[246, { x: 760, y: 300 }], [270, tipFor(del)]], g, flyEase, 40);
  const banner = { x: del.x + del.w + 30, y: del.y - 64 };
  const cont = { x: banner.x + 339, y: banner.y + 27 };
  const pointer = path([[236, { x: 860, y: 420 }], [350, { x: 860, y: 420 }], [388, cont]], f);
  const okAt = 396;
  const status: IslandStatus = { kind: 'guide', label: 'Guide', text: 'Delete the old sheet', step: { index: 1, total: 2 } };
  return (
    <>
      <Screen>
        <Desktop t={t} active={swap < 0.5 ? 'web' : 'sheets'}>
          <div style={{ opacity: 1 - swap }}>
            <Web redact={redact} scan={f >= 76 && f <= 160 ? scan : -1} />
            <div className="demo-sent" style={{ opacity: inOut(f, 168, 222, 10) }}>
              <CueTriangle size={12} glow={false} />
              Sent: this window only · 5 details hidden on your PC
            </div>
          </div>
          {swap > 0 && (
            <div style={{ opacity: swap }}>
              <Sheets tab="Insert" chart={1} contextMenu={ramp(f, 236, 244) * (1 - ramp(f, okAt + 2, okAt + 10))} />
            </div>
          )}
        </Desktop>
        {f > 236 && (
          <>
            <Ring r={pad(del)} f={f} from={268} opacity={1 - ramp(f, okAt, okAt + 6)} />
            <div style={{ position: 'absolute', left: banner.x, top: banner.y, zIndex: 31, opacity: inOut(f, 312, okAt + 2, 8), transform: `translateY(${(1 - ramp(f, 312, 322)) * 8}px)` }}>
              <ConfirmBanner title="This deletes the sheet" detail="Cue paused so you can check first" onAction={noop} onCancel={noop} />
            </div>
            <CueCursor f={f} at={cueAt} opacity={ramp(f, 246, 252) * (1 - ramp(f, okAt + 2, okAt + 12))} />
            <Pointer p={pointer} pressed={pressedAt(f, okAt)} />
            <ClickRipple p={cont} f={f} at={okAt} />
            <Island status={status} open={ramp(f, 244, 254) * (1 - ramp(f, okAt + 10, okAt + 20))} />
          </>
        )}
      </Screen>
      <Overlay>
        <Headline f={f} kicker="Privacy" lines={['Hidden', 'on your PC.']} at={12} out={214} />
        <Headline f={f} kicker="You decide" lines={['Cue never', 'clicks for you.']} at={240} />
      </Overlay>
      <Sfx at={76} name="riser" volume={0.3} />
      <Sfx at={168} name="pop" volume={0.35} />
      <Sfx at={248} name="whoosh" volume={0.3} />
      <Sfx at={268} name="ring" volume={0.3} />
      <Sfx at={312} name="pop" volume={0.35} />
      <Sfx at={okAt} name="click" volume={0.55} />
    </>
  );
}

// ================================================================== 7. Results

function Stat({ f, at, value, label, big = true }: { f: number; at: number; value: string; label: string; big?: boolean }) {
  const v = ramp(f, at, at + 16);
  return (
    <div style={{ marginBottom: big ? 34 : 0, opacity: v, transform: `translateY(${(1 - v) * 14}px)` }}>
      <div style={{ fontSize: big ? 96 : 44, fontWeight: 700, letterSpacing: '-0.045em', lineHeight: 1, color: '#fff' }}>{value}</div>
      <div style={{ marginTop: 8, fontSize: big ? 24 : 20, color: '#C7C7CC', fontWeight: 500 }}>{label}</div>
    </div>
  );
}

export function S7Results({ t }: { t: number }) {
  const f = useCurrentFrame();
  const hit = Math.round(interpolate(f, [12, 44], [0, 90], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: flyEase }));
  const lat = interpolate(f, [88, 116], [0, 1.5], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: flyEase });
  const tilt = interpolate(f, [0, 195], [-16, -8]);
  return (
    <>
      <Screen blur={2.5} dim={0.35}>
        <Desktop t={t} />
      </Screen>
      <AbsoluteFill style={{ perspective: 2200 }}>
        <div
          className="demo-main"
          style={{
            position: 'absolute',
            left: 820,
            top: 160,
            width: 980,
            height: 640,
            transform: `rotateY(${tilt}deg) rotateX(3deg) scale(${0.98 + 0.02 * ramp(f, 0, 30)})`,
            transformOrigin: 'left center',
            opacity: ramp(f, 0, 14),
          }}
        >
          <MainWindow />
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ fontFamily: 'Geist', padding: '230px 0 0 130px' }}>
        <div style={{ fontSize: 18, fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#FF7AA0', marginBottom: 24, opacity: ramp(f, 4, 16) }}>Tested</div>
        <Stat f={f} at={8} value={`${hit}%`} label="land on the exact control" />
        <Stat f={f} at={84} value={`${lat.toFixed(1)} s`} label="typical time to answer" />
      </AbsoluteFill>
    </>
  );
}

// ================================================================== 8. Outro

export function S8Outro({ t }: { t: number }) {
  const f = useCurrentFrame();
  const ring = ramp(f, 4, 20);
  const fly = ramp(f, 8, 28, 0, 1, flyEase);
  const word = ramp(f, 16, 30);
  const end = 1 - ramp(f, 186, 210);
  return (
    <>
      <Screen blur={6} dim={0.55 + 0.45 * (1 - end)}>
        <Desktop t={t} />
      </Screen>
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', fontFamily: 'Geist', opacity: end }}>
        <svg width={560} height={253} viewBox="0 0 567 256" style={{ overflow: 'visible', transform: `scale(${0.94 + 0.06 * ring})`, marginTop: -60 }}>
          <path d={LOGO_PATHS.ring} fill="#fff" opacity={ring} />
          <path d={LOGO_PATHS.pointer} fill="#fff" opacity={Math.min(fly * 2, 1)} transform={`translate(${(1 - fly) * 90} ${(1 - fly) * 90})`} />
          <path d={WORDMARK_PATH} fill="#fff" opacity={word} transform={`translate(${(1 - word) * -14} 0)`} />
        </svg>
        <div style={{ display: 'flex', gap: 18, marginTop: 26, fontSize: 46, fontWeight: 600, letterSpacing: '-0.03em' }}>
          <span style={{ color: '#C7C7CC', opacity: ramp(f, 28, 40), transform: `translateY(${(1 - ramp(f, 28, 40)) * 10}px)` }}>Stop searching.</span>
          <span style={{ color: '#fff', opacity: ramp(f, 56, 68), transform: `translateY(${(1 - ramp(f, 56, 68)) * 10}px)` }}>Start clicking.</span>
        </div>
        <div style={{ position: 'absolute', bottom: 92, textAlign: 'center', opacity: ramp(f, 92, 108) }}>
          <div style={{ fontSize: 20, color: '#C7C7CC', marginBottom: 10 }}>Ismail Mechkene · Ghazi Meddeb · Mohamed El Habib El Fekih · Skander Boughnimi</div>
          <div style={{ fontSize: 18, color: '#8E8E93' }}>Cue for Windows 10 and 11 · github.com/Projet-Nouvelle-Tech-2026/Cue</div>
        </div>
      </AbsoluteFill>
      <Sfx at={6} name="shimmer" volume={0.4} />
    </>
  );
}
