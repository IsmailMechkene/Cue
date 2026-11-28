import { useEffect } from 'react';
import { PCM_WORKLET } from './pcmWorklet';
import { createPcmPlayer } from './pcmPlayer';
import { playSfx } from './sfx';

const SAMPLE_RATE = 16000;
// RMS of normal speech sits around 0.02–0.2; this maps it onto the 0..1 waveform level.
const LEVEL_GAIN = 6;

interface Mic {
  stream: MediaStream;
  context: AudioContext;
  node: AudioWorkletNode;
}

/**
 * Hidden window (route #/audio) that owns the microphone and the speech voice: streamed natural
 * speech from the server (pcm-*), or a Windows voice through speechSynthesis (speak).
 * The main process sends it commands (electron/audio.cjs); it sends back PCM chunks,
 * mic levels and speech events. It renders nothing.
 */
export function AudioWorker() {
  useEffect(() => {
    const api = window.cue?.audio;
    if (!api) return;
    let mic: Mic | null = null;
    let starting: Promise<void> | null = null;
    let stopRequested = false;
    const player = createPcmPlayer(
      () => api.event('speech-end'),
      (level) => api.event('voice-level', level),
    );

    async function startMic() {
      stopRequested = false;
      if (mic || starting) return;
      starting = (async () => {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
          const context = new AudioContext({ sampleRate: SAMPLE_RATE });
          const url = URL.createObjectURL(new Blob([PCM_WORKLET], { type: 'text/javascript' }));
          await context.audioWorklet.addModule(url);
          URL.revokeObjectURL(url);
          const node = new AudioWorkletNode(context, 'pcm-capture');
          node.port.onmessage = (e: MessageEvent<{ pcm: ArrayBuffer; level: number }>) => {
            api!.chunk(e.data.pcm);
            api!.level(Math.min(1, e.data.level * LEVEL_GAIN));
          };
          context.createMediaStreamSource(stream).connect(node);
          mic = { stream, context, node };
          if (stopRequested) stopMic();
        } catch (err) {
          const name = (err as DOMException).name;
          api!.event('mic-error', {
            code: name === 'NotAllowedError' ? 'denied' : name === 'NotFoundError' ? 'no-device' : 'failed',
            message: String((err as Error).message ?? err),
          });
        } finally {
          starting = null;
        }
      })();
    }

    function stopMic() {
      stopRequested = true;
      if (!mic) return;
      mic.node.port.onmessage = null;
      mic.stream.getTracks().forEach((t) => t.stop());
      mic.context.close();
      mic = null;
      api!.level(0);
      api!.event('mic-stopped');
    }

    function speak({ text, voice, rate, lang }: { text: string; voice: string; rate: number; lang: string }) {
      const synth = window.speechSynthesis;
      synth.cancel();
      if (!text) return;
      const u = new SpeechSynthesisUtterance(text);
      const voices = synth.getVoices();
      u.voice = voices.find((v) => v.name === voice) ?? voices.find((v) => v.lang === lang) ?? voices.find((v) => v.lang.startsWith(lang.split('-')[0])) ?? null;
      u.lang = u.voice?.lang ?? lang;
      u.rate = rate;
      u.onend = () => api!.event('speech-end');
      u.onerror = (e) => api!.event('speech-end', { error: e.error });
      synth.speak(u);
    }

    const off = api.onCommand((cmd) => {
      switch (cmd.type) {
        case 'mic-start':
          startMic();
          break;
        case 'mic-stop':
          stopMic();
          break;
        case 'speak':
          speak(cmd);
          break;
        case 'pcm-start':
          window.speechSynthesis.cancel();
          player.start(cmd.sampleRate);
          break;
        case 'pcm-chunk':
          player.push(cmd.data);
          break;
        case 'pcm-end':
          player.end();
          break;
        case 'speech-cancel':
          player.stop();
          window.speechSynthesis.cancel();
          break;
        case 'sfx':
          playSfx(cmd.name);
          break;
      }
    });
    api.event('ready');

    return () => {
      off();
      stopMic();
      player.stop();
      window.speechSynthesis.cancel();
    };
  }, []);

  return null;
}
