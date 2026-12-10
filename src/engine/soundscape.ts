/**
 * 32 ambient sounds synthesized live with the Web Audio API: no audio files.
 * Each recipe builds nodes into `out` and returns a stop function.
 */

type Stop = () => void;
type Recipe = (ac: AudioContext, out: AudioNode) => Stop;

export interface Sound {
  id: string;
  name: string;
  group: 'Bowls' | 'Water' | 'Nature' | 'Drones';
  recipe: Recipe;
}

/* ---------------- building blocks ---------------- */

const noiseCache = new WeakMap<AudioContext, Record<string, AudioBuffer>>();

function noiseBuffer(ac: AudioContext, color: 'white' | 'pink' | 'brown') {
  const cache = noiseCache.get(ac) ?? {};
  noiseCache.set(ac, cache);
  if (cache[color]) return cache[color];
  const len = ac.sampleRate * 6;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (color === 'white') d[i] = w * 0.5;
    else if (color === 'pink') {
      b0 = 0.99765 * b0 + w * 0.099;
      b1 = 0.963 * b1 + w * 0.2965;
      b2 = 0.57 * b2 + w * 1.0526;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12;
    } else {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.2;
    }
  }
  return (cache[color] = buf);
}

function noise(ac: AudioContext, color: 'white' | 'pink' | 'brown') {
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac, color);
  src.loop = true;
  src.start(0, Math.random() * 5);
  return src;
}

function lfo(ac: AudioContext, rate: number, depth: number, target: AudioParam) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.frequency.value = rate;
  g.gain.value = depth;
  o.connect(g).connect(target);
  o.start();
  return o;
}

interface NoiseOpts {
  color: 'white' | 'pink' | 'brown';
  type: BiquadFilterType;
  freq: number;
  q?: number;
  gain: number;
  swell?: [rate: number, depth: number];
  sweep?: [rate: number, hz: number];
  /** Optional second filter, e.g. highpass to thin the low end. */
  hp?: number;
}

const noiseLayer = (o: NoiseOpts): Recipe => (ac, out) => {
  const src = noise(ac, o.color);
  const f = ac.createBiquadFilter();
  f.type = o.type;
  f.frequency.value = o.freq;
  f.Q.value = o.q ?? 0.7;
  const g = ac.createGain();
  g.gain.value = o.gain;
  let chain: AudioNode = src.connect(f);
  if (o.hp) {
    const h = ac.createBiquadFilter();
    h.type = 'highpass';
    h.frequency.value = o.hp;
    chain = chain.connect(h);
  }
  chain.connect(g).connect(out);
  const mods = [
    o.swell && lfo(ac, o.swell[0], o.gain * o.swell[1], g.gain),
    o.sweep && lfo(ac, o.sweep[0], o.sweep[1], f.frequency),
  ].filter(Boolean) as OscillatorNode[];
  return () => {
    src.stop();
    mods.forEach((m) => m.stop());
    g.disconnect();
  };
};

/** Repeats `fire` at random intervals between min and max seconds. */
function every(min: number, max: number, fire: () => void): Stop {
  let t = 0;
  const go = () => {
    fire();
    t = window.setTimeout(go, (min + Math.random() * (max - min)) * 1000);
  };
  t = window.setTimeout(go, Math.random() * 600);
  return () => clearTimeout(t);
}

/** Singing bowl: inharmonic partials with slow beating and a long decay. */
const bowl = (freq: number, gap: number, decay: number): Recipe => (ac, out) => {
  const bus = ac.createGain();
  bus.gain.value = 0.22;
  bus.connect(out);
  const partials: [number, number][] = [[1, 1], [2.71, 0.5], [5.15, 0.24], [8.1, 0.1]];
  const strike = () => {
    const t = ac.currentTime;
    for (const [ratio, amp] of partials) {
      for (const det of [1, 1.0035]) {
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.frequency.value = freq * ratio * det;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(amp * 0.5, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + decay / ratio ** 0.4);
        o.connect(g).connect(bus);
        o.start(t);
        o.stop(t + decay + 0.1);
      }
    }
  };
  const stop = every(gap * 0.8, gap * 1.2, strike);
  return () => {
    stop();
    bus.gain.setTargetAtTime(0, ac.currentTime, 0.4);
    setTimeout(() => bus.disconnect(), 2000);
  };
};

/** Sustained chord of slightly detuned oscillators under a breathing lowpass. */
const drone = (freqs: number[], wave: OscillatorType, cutoff: number, gain: number, breathe = 0.05): Recipe => (ac, out) => {
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = cutoff;
  const g = ac.createGain();
  g.gain.value = gain / Math.sqrt(freqs.length);
  f.connect(g).connect(out);
  const oscs = freqs.flatMap((hz) =>
    [-4, 4].map((cents) => {
      const o = ac.createOscillator();
      o.type = wave;
      o.frequency.value = hz;
      o.detune.value = cents;
      o.connect(f);
      o.start();
      return o;
    })
  );
  const mods = [lfo(ac, breathe, cutoff * 0.35, f.frequency), lfo(ac, breathe * 0.7, g.gain.value * 0.25, g.gain)];
  return () => [...oscs, ...mods].forEach((o) => o.stop());
};

/** Short tonal events: drips, chirps, crickets. */
const blips = (opts: { min: number; max: number; hz: [number, number]; dur: number; gain: number; sweep?: number; burst?: number; wave?: OscillatorType }): Recipe => (ac, out) => {
  const bus = ac.createGain();
  bus.gain.value = opts.gain;
  bus.connect(out);
  const stop = every(opts.min, opts.max, () => {
    const n = opts.burst ?? 1;
    const base = opts.hz[0] + Math.random() * (opts.hz[1] - opts.hz[0]);
    for (let i = 0; i < n; i++) {
      const t = ac.currentTime + i * opts.dur * 1.6;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = opts.wave ?? 'sine';
      o.frequency.setValueAtTime(base, t);
      if (opts.sweep) o.frequency.exponentialRampToValueAtTime(base * opts.sweep, t + opts.dur);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(1, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, t + opts.dur);
      o.connect(g).connect(bus);
      o.start(t);
      o.stop(t + opts.dur + 0.05);
    }
  });
  return () => {
    stop();
    setTimeout(() => bus.disconnect(), 1500);
  };
};

/** Fire: crackle bursts over a low rumble. */
const campfire: Recipe = (ac, out) => {
  const rumble = noiseLayer({ color: 'brown', type: 'lowpass', freq: 220, gain: 0.35, swell: [0.3, 0.3] })(ac, out);
  const bus = ac.createGain();
  bus.gain.value = 0.5;
  const hp = ac.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 1500;
  hp.connect(bus).connect(out);
  const stop = every(0.05, 0.5, () => {
    const t = ac.currentTime;
    const src = noise(ac, 'white');
    const g = ac.createGain();
    g.gain.setValueAtTime(0.6 * Math.random(), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.02 + Math.random() * 0.05);
    src.connect(g).connect(hp);
    src.stop(t + 0.1);
  });
  return () => {
    rumble();
    stop();
  };
};

/** Distant thunder: occasional slow low swells. */
const thunder: Recipe = (ac, out) => {
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 140;
  const g = ac.createGain();
  g.gain.value = 0;
  const src = noise(ac, 'brown');
  src.connect(f).connect(g).connect(out);
  const stop = every(9, 20, () => {
    const t = ac.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setTargetAtTime(0.9, t, 0.6);
    g.gain.setTargetAtTime(0, t + 2.5, 1.8);
  });
  return () => {
    stop();
    src.stop();
  };
};

const combine = (...recipes: Recipe[]): Recipe => (ac, out) => {
  const stops = recipes.map((r) => r(ac, out));
  return () => stops.forEach((s) => s());
};

/* ---------------- the 32 sounds ---------------- */

export const SOUNDS: Sound[] = [
  // Bowls: long-sustain singing bowls at different pitches
  { id: 'bowl-a2', name: 'Deep bowl', group: 'Bowls', recipe: bowl(110, 14, 22) },
  { id: 'bowl-c3', name: 'Low bowl', group: 'Bowls', recipe: bowl(130.8, 13, 20) },
  { id: 'bowl-d3', name: 'Earth bowl', group: 'Bowls', recipe: bowl(146.8, 12, 18) },
  { id: 'bowl-f3', name: 'Heart bowl', group: 'Bowls', recipe: bowl(174.6, 11, 17) },
  { id: 'bowl-g3', name: 'Warm bowl', group: 'Bowls', recipe: bowl(196, 10, 16) },
  { id: 'bowl-a3', name: 'Clear bowl', group: 'Bowls', recipe: bowl(220, 10, 15) },
  { id: 'bowl-c4', name: 'Bright bowl', group: 'Bowls', recipe: bowl(261.6, 9, 13) },
  { id: 'bowl-e4', name: 'Chime bowl', group: 'Bowls', recipe: bowl(329.6, 8, 11) },
  // Water
  { id: 'ocean', name: 'Ocean swell', group: 'Water', recipe: noiseLayer({ color: 'brown', type: 'lowpass', freq: 520, gain: 0.5, swell: [0.08, 0.7] }) },
  { id: 'ocean-deep', name: 'Deep ocean', group: 'Water', recipe: noiseLayer({ color: 'brown', type: 'lowpass', freq: 280, gain: 0.6, swell: [0.05, 0.5] }) },
  { id: 'surf', name: 'Shoreline', group: 'Water', recipe: noiseLayer({ color: 'pink', type: 'lowpass', freq: 1400, gain: 0.35, swell: [0.11, 0.85], sweep: [0.11, 500] }) },
  { id: 'rain', name: 'Light rain', group: 'Water', recipe: noiseLayer({ color: 'white', type: 'highpass', freq: 2600, gain: 0.12, swell: [0.2, 0.15] }) },
  { id: 'rain-heavy', name: 'Heavy rain', group: 'Water', recipe: noiseLayer({ color: 'pink', type: 'lowpass', freq: 6000, hp: 350, gain: 0.4, swell: [0.15, 0.15] }) },
  { id: 'stream', name: 'Stream', group: 'Water', recipe: noiseLayer({ color: 'white', type: 'bandpass', freq: 1800, q: 0.8, gain: 0.25, sweep: [2.7, 500] }) },
  { id: 'underwater', name: 'Underwater', group: 'Water', recipe: noiseLayer({ color: 'brown', type: 'lowpass', freq: 170, gain: 0.7, swell: [0.12, 0.3] }) },
  { id: 'drips', name: 'Cave drips', group: 'Water', recipe: blips({ min: 0.4, max: 2.2, hz: [700, 1600], dur: 0.12, gain: 0.12, sweep: 1.8 }) },
  // Nature
  { id: 'wind', name: 'Wind', group: 'Nature', recipe: noiseLayer({ color: 'pink', type: 'bandpass', freq: 600, q: 1.2, gain: 0.45, swell: [0.07, 0.6], sweep: [0.05, 300] }) },
  { id: 'leaves', name: 'Rustling leaves', group: 'Nature', recipe: noiseLayer({ color: 'white', type: 'bandpass', freq: 3800, q: 0.6, gain: 0.14, swell: [0.23, 0.7] }) },
  { id: 'crickets', name: 'Crickets', group: 'Nature', recipe: blips({ min: 0.3, max: 0.9, hz: [4300, 4700], dur: 0.025, gain: 0.05, burst: 4 }) },
  { id: 'birds', name: 'Birdsong', group: 'Nature', recipe: blips({ min: 0.8, max: 4, hz: [2200, 4200], dur: 0.09, gain: 0.07, sweep: 1.5, burst: 3 }) },
  { id: 'fire', name: 'Campfire', group: 'Nature', recipe: campfire },
  { id: 'thunder', name: 'Distant thunder', group: 'Nature', recipe: thunder },
  { id: 'night', name: 'Summer night', group: 'Nature', recipe: combine(blips({ min: 0.5, max: 1.4, hz: [3600, 3900], dur: 0.03, gain: 0.03, burst: 3 }), noiseLayer({ color: 'brown', type: 'lowpass', freq: 300, gain: 0.15, swell: [0.05, 0.4] })) },
  { id: 'rain-roof', name: 'Rain on a roof', group: 'Nature', recipe: combine(noiseLayer({ color: 'pink', type: 'bandpass', freq: 2400, q: 0.5, gain: 0.18 }), blips({ min: 0.03, max: 0.25, hz: [1800, 3500], dur: 0.02, gain: 0.05 })) },
  // Drones
  { id: 'om', name: 'Om drone', group: 'Drones', recipe: drone([136.1, 272.2], 'triangle', 900, 0.25) },
  { id: 'pad', name: 'Warm pad', group: 'Drones', recipe: drone([110, 164.8, 220], 'sawtooth', 650, 0.12) },
  { id: 'fifth', name: 'Open fifth', group: 'Drones', recipe: drone([65.4, 98], 'sawtooth', 500, 0.14) },
  { id: 'shruti', name: 'Shruti box', group: 'Drones', recipe: drone([73.4, 110, 146.8], 'square', 700, 0.08, 0.09) },
  { id: 'hum', name: 'Low hum', group: 'Drones', recipe: drone([55], 'sine', 400, 0.35) },
  { id: 'air', name: 'Airy pad', group: 'Drones', recipe: drone([440, 659.3, 880], 'sine', 2200, 0.08, 0.08) },
  { id: 'harmonic', name: 'Harmonic series', group: 'Drones', recipe: drone([110, 220, 330, 440, 550], 'sine', 1800, 0.14, 0.03) },
  { id: 'space', name: 'Deep space', group: 'Drones', recipe: drone([41.2, 61.7], 'sine', 300, 0.35, 0.02) },
];

/** Mixer: one AudioContext, a master volume, and per-sound levels. */
export class Mixer {
  private ac: AudioContext | null = null;
  private master: GainNode | null = null;
  private playing = new Map<string, { stop: Stop; gain: GainNode }>();

  private ensure() {
    if (!this.ac) {
      this.ac = new AudioContext();
      const comp = this.ac.createDynamicsCompressor();
      this.master = this.ac.createGain();
      this.master.gain.value = 0.7;
      this.master.connect(comp).connect(this.ac.destination);
    }
    void this.ac.resume();
    return this.ac;
  }

  isPlaying = (id: string) => this.playing.has(id);

  start(id: string, level = 0.6) {
    if (this.playing.has(id)) return;
    const ac = this.ensure();
    const sound = SOUNDS.find((s) => s.id === id)!;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0, ac.currentTime);
    gain.gain.linearRampToValueAtTime(level, ac.currentTime + 1.5);
    gain.connect(this.master!);
    this.playing.set(id, { stop: sound.recipe(ac, gain), gain });
  }

  stop(id: string) {
    const p = this.playing.get(id);
    if (!p || !this.ac) return;
    this.playing.delete(id);
    p.gain.gain.setTargetAtTime(0, this.ac.currentTime, 0.3);
    setTimeout(() => {
      p.stop();
      p.gain.disconnect();
    }, 1500);
  }

  level(id: string, v: number) {
    const p = this.playing.get(id);
    if (p && this.ac) p.gain.gain.setTargetAtTime(v, this.ac.currentTime, 0.1);
  }

  volume(v: number) {
    if (this.master && this.ac) this.master.gain.setTargetAtTime(v, this.ac.currentTime, 0.1);
  }

  stopAll() {
    [...this.playing.keys()].forEach((id) => this.stop(id));
  }
}
