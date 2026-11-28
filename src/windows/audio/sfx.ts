// Interface sounds, synthesised with Web Audio: no files to ship, and they stay soft and short.

let context: AudioContext | null = null;

/**
 * island-open: a soft two-note "bloom" (a fifth gliding up, quick attack, ~0.4 s tail) under a
 * breath of filtered air, quiet enough to sit under whatever is playing.
 */
export function playSfx(name: 'island-open') {
  if (name !== 'island-open') return;
  context ??= new AudioContext();
  const ctx = context;
  if (ctx.state === 'suspended') void ctx.resume();
  const t = ctx.currentTime + 0.01;

  const out = ctx.createGain();
  out.gain.value = 0.16;
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 2400;
  tone.connect(out).connect(ctx.destination);

  // Two sine partials a fifth apart, the second a touch later: rises like the panel unfolding.
  [
    { from: 520, to: 660, delay: 0, level: 0.7 },
    { from: 780, to: 990, delay: 0.045, level: 0.4 },
  ].forEach(({ from, to, delay, level }) => {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(from, t + delay);
    osc.frequency.exponentialRampToValueAtTime(to, t + delay + 0.12);
    env.gain.setValueAtTime(0.0001, t + delay);
    env.gain.exponentialRampToValueAtTime(level, t + delay + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t + delay + 0.42);
    osc.connect(env).connect(tone);
    osc.start(t + delay);
    osc.stop(t + delay + 0.45);
  });

  // A short breath of band-passed noise, swept up: the "whoosh" of the panel opening.
  const noise = ctx.createBufferSource();
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  noise.buffer = buf;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 0.8;
  band.frequency.setValueAtTime(600, t);
  band.frequency.exponentialRampToValueAtTime(3200, t + 0.2);
  const air = ctx.createGain();
  air.gain.setValueAtTime(0.0001, t);
  air.gain.exponentialRampToValueAtTime(0.12, t + 0.05);
  air.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
  noise.connect(band).connect(air).connect(out);
  noise.start(t);
  noise.stop(t + 0.25);
}
