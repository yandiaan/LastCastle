// LAST CASTLE — Procedural 8-bit WebAudio SFX (zero audio files, lazy AudioContext).
// Never throws when WebAudio is unavailable or autoplay is blocked.

export const SFX_NAMES = [
  'build',
  'promote',
  'sell',
  'hit',
  'death',
  'leak',
  'waveStart',
  'win',
  'lose',
  'fuse',
  'click',
  'error',
] as const;

export type SfxName = (typeof SFX_NAMES)[number];

let soundEnabled = true;
let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function getAudioContext(): AudioContext | null {
  if (audioCtx !== null) return audioCtx;
  if (typeof globalThis.AudioContext === 'undefined') return null;
  try {
    audioCtx = new globalThis.AudioContext();
    return audioCtx;
  } catch {
    return null;
  }
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
  if (noiseBuffer !== null && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  try {
    const length = Math.floor(ctx.sampleRate * 0.35);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Deterministic LFSR-style retro noise (also avoids harsh DC offset)
    let lfsr = 0xace1;
    for (let i = 0; i < length; i++) {
      const bit = ((lfsr >> 0) ^ (lfsr >> 2) ^ (lfsr >> 3) ^ (lfsr >> 5)) & 1;
      lfsr = (lfsr >> 1) | (bit << 15);
      data[i] = (lfsr & 1) === 1 ? 0.8 : -0.8;
    }
    noiseBuffer = buf;
    return buf;
  } catch {
    return null;
  }
}

type ToneSpec = {
  type: OscillatorType;
  start: number;
  duration: number;
  freq: number;
  freqEnd?: number;
  gain: number;
};

function scheduleTone(ctx: AudioContext, dest: AudioNode, spec: ToneSpec): void {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = spec.type;
  osc.frequency.setValueAtTime(spec.freq, spec.start);
  if (spec.freqEnd !== undefined && spec.freqEnd > 0) {
    osc.frequency.exponentialRampToValueAtTime(spec.freqEnd, spec.start + spec.duration);
  }

  env.gain.setValueAtTime(0.0001, spec.start);
  env.gain.linearRampToValueAtTime(spec.gain, spec.start + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0001, spec.start + spec.duration);

  osc.connect(env);
  env.connect(dest);
  osc.start(spec.start);
  osc.stop(spec.start + spec.duration + 0.01);
}

type NoiseSpec = {
  start: number;
  duration: number;
  gain: number;
  filterType?: BiquadFilterType;
  filterFreq?: number;
};

function scheduleNoise(ctx: AudioContext, dest: AudioNode, spec: NoiseSpec): void {
  const buf = getNoiseBuffer(ctx);
  if (!buf) return;
  const src = ctx.createBufferSource();
  src.buffer = buf;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, spec.start);
  env.gain.linearRampToValueAtTime(spec.gain, spec.start + 0.005);
  env.gain.exponentialRampToValueAtTime(0.0001, spec.start + spec.duration);

  if (spec.filterFreq !== undefined) {
    const filter = ctx.createBiquadFilter();
    filter.type = spec.filterType ?? 'lowpass';
    filter.frequency.setValueAtTime(spec.filterFreq, spec.start);
    src.connect(filter);
    filter.connect(env);
  } else {
    src.connect(env);
  }

  env.connect(dest);
  src.start(spec.start);
  src.stop(spec.start + spec.duration + 0.01);
}

function synthesize(ctx: AudioContext, dest: AudioNode, name: SfxName): void {
  const t = ctx.currentTime;

  switch (name) {
    case 'build': {
      scheduleNoise(ctx, dest, { start: t, duration: 0.055, gain: 0.35, filterType: 'lowpass', filterFreq: 550 });
      scheduleTone(ctx, dest, { type: 'square', start: t, duration: 0.06, freq: 220, gain: 0.28 });
      scheduleTone(ctx, dest, { type: 'square', start: t + 0.055, duration: 0.09, freq: 330, freqEnd: 440, gain: 0.25 });
      break;
    }

    case 'promote': {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        scheduleTone(ctx, dest, {
          type: 'square',
          start: t + idx * 0.055,
          duration: idx === notes.length - 1 ? 0.18 : 0.07,
          freq,
          gain: 0.26,
        });
      });
      scheduleTone(ctx, dest, { type: 'triangle', start: t, duration: 0.28, freq: 261.63, freqEnd: 523.25, gain: 0.24 });
      break;
    }

    case 'sell': {
      scheduleTone(ctx, dest, { type: 'square', start: t, duration: 0.055, freq: 987.77, gain: 0.24 });
      scheduleTone(ctx, dest, { type: 'square', start: t + 0.055, duration: 0.13, freq: 1318.51, gain: 0.24 });
      break;
    }

    case 'hit': {
      scheduleNoise(ctx, dest, { start: t, duration: 0.04, gain: 0.28, filterType: 'bandpass', filterFreq: 1400 });
      scheduleTone(ctx, dest, { type: 'square', start: t, duration: 0.05, freq: 240, freqEnd: 85, gain: 0.26 });
      break;
    }

    case 'death': {
      scheduleTone(ctx, dest, { type: 'triangle', start: t, duration: 0.12, freq: 360, freqEnd: 75, gain: 0.34 });
      scheduleNoise(ctx, dest, { start: t + 0.02, duration: 0.09, gain: 0.22, filterType: 'lowpass', filterFreq: 900 });
      break;
    }

    case 'leak': {
      scheduleTone(ctx, dest, { type: 'square', start: t, duration: 0.14, freq: 155, freqEnd: 110, gain: 0.32 });
      scheduleTone(ctx, dest, { type: 'sawtooth', start: t + 0.11, duration: 0.2, freq: 116.54, freqEnd: 78, gain: 0.28 });
      scheduleNoise(ctx, dest, { start: t, duration: 0.12, gain: 0.22, filterType: 'lowpass', filterFreq: 420 });
      break;
    }

    case 'waveStart': {
      scheduleTone(ctx, dest, { type: 'triangle', start: t, duration: 0.16, freq: 293.66, gain: 0.35 });
      scheduleTone(ctx, dest, { type: 'square', start: t, duration: 0.16, freq: 293.66, gain: 0.16 });
      scheduleTone(ctx, dest, { type: 'triangle', start: t + 0.15, duration: 0.32, freq: 440, gain: 0.35 });
      scheduleTone(ctx, dest, { type: 'square', start: t + 0.15, duration: 0.32, freq: 440, gain: 0.18 });
      break;
    }

    case 'win': {
      const melody: ReadonlyArray<readonly [number, number, number]> = [
        [523.25, 0.0, 0.09],
        [659.25, 0.09, 0.09],
        [783.99, 0.18, 0.09],
        [880.0, 0.27, 0.1],
        [1046.5, 0.38, 0.32],
      ];
      for (const [freq, offset, dur] of melody) {
        scheduleTone(ctx, dest, { type: 'square', start: t + offset, duration: dur, freq, gain: 0.24 });
        scheduleTone(ctx, dest, { type: 'triangle', start: t + offset, duration: dur, freq: freq / 2, gain: 0.22 });
      }
      break;
    }

    case 'lose': {
      const melody: ReadonlyArray<readonly [number, number, number]> = [
        [392.0, 0.0, 0.14],
        [349.23, 0.15, 0.14],
        [311.13, 0.3, 0.16],
        [261.63, 0.47, 0.36],
      ];
      for (const [freq, offset, dur] of melody) {
        scheduleTone(ctx, dest, { type: 'triangle', start: t + offset, duration: dur, freq, gain: 0.32 });
        scheduleTone(ctx, dest, { type: 'square', start: t + offset, duration: dur, freq: freq / 2, gain: 0.14 });
      }
      break;
    }

    case 'fuse': {
      const shimmer = [330, 440, 554.37, 659.25, 880, 1108.73];
      shimmer.forEach((freq, idx) => {
        scheduleTone(ctx, dest, {
          type: 'square',
          start: t + idx * 0.04,
          duration: 0.09,
          freq,
          gain: 0.2,
        });
      });
      scheduleTone(ctx, dest, { type: 'triangle', start: t + 0.22, duration: 0.28, freq: 554.37, freqEnd: 880, gain: 0.3 });
      scheduleNoise(ctx, dest, { start: t + 0.2, duration: 0.15, gain: 0.18, filterType: 'highpass', filterFreq: 1800 });
      break;
    }

    case 'click': {
      scheduleTone(ctx, dest, { type: 'square', start: t, duration: 0.025, freq: 880, freqEnd: 620, gain: 0.18 });
      break;
    }

    case 'error': {
      scheduleTone(ctx, dest, { type: 'square', start: t, duration: 0.075, freq: 165, gain: 0.26 });
      scheduleTone(ctx, dest, { type: 'square', start: t + 0.09, duration: 0.1, freq: 130, gain: 0.26 });
      break;
    }
  }
}

export function setSoundEnabled(on: boolean): void {
  soundEnabled = on;
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

/** Call on the first user gesture to unlock WebAudio on mobile browsers. */
export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
  } catch {
    // Ignore when audio cannot be unlocked.
  }
}

export function playSfx(name: SfxName): void {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.28, ctx.currentTime);
    master.connect(ctx.destination);
    synthesize(ctx, master, name);
  } catch {
    // Never throw when audio playback is unavailable.
  }
}
