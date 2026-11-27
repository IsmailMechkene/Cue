/**
 * Plays streamed PCM16 LE mono (the server's natural voice) as it arrives: each chunk becomes
 * an AudioBuffer scheduled right after the previous one, so playback starts with the first
 * chunk instead of waiting for the whole answer. `onEnd` fires once the last queued audio has
 * played after end(); stop() drops everything without firing it. `onLevel` reports how loud
 * the voice is right now (0..1, ~30 Hz while playing), so the island can move with it.
 */
export function createPcmPlayer(onEnd: () => void, onLevel: (level: number) => void = () => {}) {
  let ctx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let meter: ReturnType<typeof setInterval> | null = null;
  const LEVEL_GAIN = 4;
  let rate = 24000;
  let next = 0;
  let ending = false;
  /** An odd byte left over from the previous chunk (a sample split across two chunks). */
  let carry: number | null = null;
  const playing = new Set<AudioBufferSourceNode>();

  function stopMeter() {
    if (meter) clearInterval(meter);
    meter = null;
    onLevel(0);
  }

  function startMeter() {
    if (meter || !analyser) return;
    const data = new Float32Array(analyser.fftSize);
    meter = setInterval(() => {
      if (!analyser) return;
      analyser.getFloatTimeDomainData(data);
      let sum = 0;
      for (const v of data) sum += v * v;
      onLevel(Math.min(1, Math.sqrt(sum / data.length) * LEVEL_GAIN));
    }, 33);
  }

  function finishIfDone() {
    if (ending && playing.size === 0) {
      ending = false;
      stopMeter();
      onEnd();
    }
  }

  return {
    start(sampleRate: number) {
      this.stop();
      if (!ctx || rate !== sampleRate) {
        void ctx?.close();
        ctx = new AudioContext({ sampleRate });
        analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        analyser.connect(ctx.destination);
        rate = sampleRate;
      }
      void ctx.resume();
      next = 0;
    },

    push(chunk: Uint8Array) {
      if (!ctx) return;
      let bytes = chunk;
      if (carry !== null) {
        bytes = new Uint8Array(chunk.byteLength + 1);
        bytes[0] = carry;
        bytes.set(chunk, 1);
        carry = null;
      }
      if (bytes.byteLength % 2) {
        carry = bytes[bytes.byteLength - 1];
        bytes = bytes.subarray(0, bytes.byteLength - 1);
      }
      const samples = bytes.byteLength / 2;
      if (!samples) return;

      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const buffer = ctx.createBuffer(1, samples, rate);
      const out = buffer.getChannelData(0);
      for (let i = 0; i < samples; i++) out[i] = view.getInt16(i * 2, true) / 32768;

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(analyser ?? ctx.destination);
      // A small lead on the first chunk (and after a stall) keeps chunk joins gapless.
      const at = Math.max(next, ctx.currentTime + 0.04);
      source.start(at);
      next = at + buffer.duration;
      playing.add(source);
      startMeter();
      source.onended = () => {
        playing.delete(source);
        finishIfDone();
      };
    },

    /** No more chunks are coming. */
    end() {
      ending = true;
      finishIfDone();
    },

    stop() {
      for (const source of playing) {
        source.onended = null;
        try {
          source.stop();
        } catch {
          /* not started yet */
        }
      }
      playing.clear();
      ending = false;
      carry = null;
      stopMeter();
    },
  };
}
