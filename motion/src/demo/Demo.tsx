import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion';
import vo from './vo.json';
import { FPS, ramp } from './kit';
import { S1Hook, S2Reveal, S3Ask, S4Guide, S5Type, S6Privacy, S7Results, S8Outro } from './scenes';
import { SyncCssAnimations } from './sync';

/**
 * The product demo: ~71 s, 1920×1080, 30 fps. Each scene has its own voiceover line (vo/<id>.mp3,
 * made by scripts/voiceover.py) starting `voAt` frames into it. Scenes overlap by FADE frames and
 * cross-fade. The music bed ducks under the voice.
 */
const FADE = 12;
const SCENES = [
  { id: 's1', C: S1Hook, dur: 180, voAt: 16 },
  { id: 's2', C: S2Reveal, dur: 150, voAt: 6 },
  { id: 's3', C: S3Ask, dur: 375, voAt: 12 },
  { id: 's4', C: S4Guide, dur: 285, voAt: 10 },
  { id: 's5', C: S5Type, dur: 255, voAt: 10 },
  { id: 's6', C: S6Privacy, dur: 480, voAt: 12 },
  { id: 's7', C: S7Results, dur: 195, voAt: 10 },
  { id: 's8', C: S8Outro, dur: 210, voAt: 6 },
] as const;

const starts = SCENES.reduce<number[]>((acc, s, i) => [...acc, i === 0 ? 0 : acc[i - 1] + SCENES[i - 1].dur], []);
export const DEMO_FRAMES = starts[starts.length - 1] + SCENES[SCENES.length - 1].dur;

type Timing = Record<string, { duration: number }>;
const voWindows = SCENES.map((s, i) => {
  const a = starts[i] + s.voAt;
  return [a, a + Math.ceil((vo as Timing)[s.id].duration * FPS)] as const;
});

/** Frames until the end of a voiceover file (its last word ends ~0.04 s before the file does). */
const voFrames = (id: string) => Math.ceil(((vo as Timing)[id].duration + 0.04) * FPS);

function musicVolume(f: number) {
  // Duck a little before each line and stay down for a beat after it, then come back up slowly:
  // a fast swell right after the last word makes the line sound cut off.
  const speaking = voWindows.some(([a, b]) => f >= a - 8 && f <= b + 20);
  const near = voWindows.reduce((m, [a, b]) => Math.min(m, f < a - 8 ? a - 8 - f : f > b + 20 ? f - b - 20 : 0), Infinity);
  const duck = speaking ? 1 : Math.max(0, 1 - near / 36);
  const base = interpolate(duck, [0, 1], [0.42, 0.14]);
  return base * ramp(f, 0, 24) * (1 - ramp(f, DEMO_FRAMES - 70, DEMO_FRAMES - 2));
}

export function Demo({ music = 'app-explainer' }: { music?: string }) {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: '#0B0B0E' }}>
      {SCENES.map(({ id, C, dur }, i) => {
        const from = starts[i];
        const local = frame - from;
        const fadeIn = i === 0 ? 1 : ramp(local, 0, FADE);
        return (
          <Sequence key={id} from={from} durationInFrames={dur + (i < SCENES.length - 1 ? FADE : 0)} name={id}>
            <AbsoluteFill style={{ opacity: fadeIn }}>
              <C t={frame} />
            </AbsoluteFill>
          </Sequence>
        );
      })}
      {SCENES.map(({ id, voAt }, i) => (
        <Sequence key={`vo-${id}`} from={starts[i] + voAt} name={`vo ${id}`} layout="none">
          {/* The file stops on the last phoneme: ease out its final 2 frames instead of a hard stop. */}
          <Audio src={staticFile(`vo/${id}.mp3`)} volume={(f) => 1 - ramp(f, voFrames(id) - 2, voFrames(id), 0, 1, (x) => x)} />
        </Sequence>
      ))}
      {music && <Audio src={staticFile(`music/${music}.mp3`)} volume={musicVolume} />}
      <SyncCssAnimations />
    </AbsoluteFill>
  );
}
