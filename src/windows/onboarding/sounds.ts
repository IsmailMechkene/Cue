// First-run sounds, synthesised with Web Audio in the onboarding window: no files to ship.
// Each one is short and soft, in the same family as the island's "bloom" (src/windows/audio/sfx.ts):
// sine partials through a low-pass, quick attack, exponential tail.

export type OnboardingSound = 'step' | 'key' | 'pop' | 'whoosh' | 'chime' | 'allowed' | 'problem' | 'fanfare';

let context: AudioContext | null = null;

function audio() {
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume();
  return context;
}

/** Output bus: master level plus a low-pass that takes the edge off every sound. */
function bus(ctx: AudioContext, level: number, cutoff = 2600) {
  const out = ctx.createGain();
  out.gain.value = level;
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = cutoff;
  tone.connect(out).connect(ctx.destination);
  return tone;
}

interface Note {
  freq: number;
  /** Glide to this pitch over the first 120 ms. */
  to?: number;
  at?: number;
  level?: number;
  decay?: number;
  type?: OscillatorType;
}

function notes(ctx: AudioContext, dest: AudioNode, t: number, list: Note[]) {
  for (const { freq, to, at = 0, level = 0.6, decay = 0.4, type = 'sine' } of list) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t + at);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + at + 0.12);
    env.gain.setValueAtTime(0.0001, t + at);
    env.gain.exponentialRampToValueAtTime(level, t + at + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t + at + decay);
    osc.connect(env).connect(dest);
    osc.start(t + at);
    osc.stop(t + at + decay + 0.05);
  }
}

/** Band-passed noise swept between two centre frequencies: air, a whoosh, a key's thock. */
function air(ctx: AudioContext, dest: AudioNode, t: number, from: number, to: number, length: number, level: number) {
  const src = ctx.createBufferSource();
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * length), ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  src.buffer = buf;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 0.9;
  band.frequency.setValueAtTime(from, t);
  band.frequency.exponentialRampToValueAtTime(to, t + length * 0.85);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(level, t + length * 0.3);
  env.gain.exponentialRampToValueAtTime(0.0001, t + length);
  src.connect(band).connect(env).connect(dest);
  src.start(t);
  src.stop(t + length);
}

/**
 * step: a light tick when the page changes · key: a keycap going down · pop: the triangle
 * appearing · whoosh: the glide to a control · chime: the ring landing · allowed: a permission
 * granted · problem: a soft low "not yet" · fanfare: the first real answer.
 */
export function play(name: OnboardingSound) {
  const ctx = audio();
  const t = ctx.currentTime + 0.01;
  switch (name) {
    case 'step':
      return notes(ctx, bus(ctx, 0.1), t, [{ freq: 880, to: 990, decay: 0.12 }]);
    case 'key': {
      const out = bus(ctx, 0.14, 1800);
      air(ctx, out, t, 900, 500, 0.06, 0.5);
      return notes(ctx, out, t, [{ freq: 180, decay: 0.07, level: 0.5, type: 'triangle' }]);
    }
    case 'pop':
      return notes(ctx, bus(ctx, 0.14), t, [{ freq: 420, to: 760, decay: 0.18 }]);
    case 'whoosh':
      return air(ctx, bus(ctx, 0.12, 4000), t, 500, 2800, 0.42, 0.9);
    case 'chime':
      return notes(ctx, bus(ctx, 0.13), t, [
        { freq: 1046.5, decay: 0.7, level: 0.6 },
        { freq: 1568, at: 0.06, decay: 0.6, level: 0.3 },
      ]);
    case 'allowed':
      return notes(ctx, bus(ctx, 0.14), t, [
        { freq: 659.3, decay: 0.3 },
        { freq: 987.8, at: 0.08, decay: 0.45, level: 0.5 },
      ]);
    case 'problem':
      return notes(ctx, bus(ctx, 0.12, 1400), t, [
        { freq: 330, decay: 0.2, type: 'triangle' },
        { freq: 262, at: 0.12, decay: 0.3, type: 'triangle' },
      ]);
    case 'fanfare': {
      // C major arpeggio up to the octave, then a shimmer of air.
      const out = bus(ctx, 0.14, 3200);
      notes(ctx, out, t, [
        { freq: 523.3, decay: 0.35 },
        { freq: 659.3, at: 0.09, decay: 0.35 },
        { freq: 784, at: 0.18, decay: 0.4 },
        { freq: 1046.5, at: 0.27, decay: 0.9, level: 0.7 },
        { freq: 1568, at: 0.27, decay: 0.8, level: 0.25 },
      ]);
      return air(ctx, out, t + 0.25, 2000, 6000, 0.6, 0.25);
    }
  }
}
