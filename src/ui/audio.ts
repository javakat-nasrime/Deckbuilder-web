/**
 * Tiny synthesized sound effects (Web Audio). No sample files, so nothing to
 * license. Sounds are short envelopes on oscillators and filtered noise.
 */
let ac: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let muted = localStorage.getItem('lamplighter.muted') === '1';

export function isMuted() {
  return muted;
}

export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('lamplighter.muted', m ? '1' : '0');
}

function ensure(): AudioContext | null {
  if (muted) return null;
  try {
    if (!ac) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = 0.5;
      master.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') void ac.resume();
    return ac;
  } catch {
    return null;
  }
}

function tone(freq: number, dur: number, opts: { type?: OscillatorType; vol?: number; delay?: number; slide?: number } = {}) {
  const a = ensure();
  if (!a || !master) return;
  const t = a.currentTime + (opts.delay ?? 0);
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = opts.type ?? 'sine';
  o.frequency.setValueAtTime(freq, t);
  if (opts.slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * opts.slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(opts.vol ?? 0.3, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function hiss(dur: number, opts: { freq?: number; q?: number; vol?: number; delay?: number; type?: BiquadFilterType } = {}) {
  const a = ensure();
  if (!a || !master || !noise) return;
  const t = a.currentTime + (opts.delay ?? 0);
  const s = a.createBufferSource();
  s.buffer = noise;
  const f = a.createBiquadFilter();
  f.type = opts.type ?? 'bandpass';
  f.frequency.value = opts.freq ?? 1800;
  f.Q.value = opts.q ?? 1;
  const g = a.createGain();
  g.gain.setValueAtTime(opts.vol ?? 0.3, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t);
  s.stop(t + dur + 0.05);
}

const HOUR_NOTE: Record<string, number> = { dawn: 659, noon: 784, gloam: 523, midnight: 440, vigil: 587 };

export const sfx = {
  tap: () => tone(880, 0.05, { type: 'triangle', vol: 0.08 }),
  card: () => hiss(0.16, { freq: 2600, q: 0.7, vol: 0.25 }),
  charge: (hour: string) => {
    const f = HOUR_NOTE[hour] ?? 600;
    tone(f, 0.25, { type: 'sine', vol: 0.12 });
    tone(f * 2, 0.18, { type: 'sine', vol: 0.05, delay: 0.03 });
  },
  hit: () => {
    tone(140, 0.18, { type: 'triangle', vol: 0.4, slide: 0.5 });
    hiss(0.12, { freq: 900, q: 0.8, vol: 0.3 });
  },
  hurt: () => {
    tone(110, 0.3, { type: 'sawtooth', vol: 0.15, slide: 0.6 });
    hiss(0.2, { freq: 500, q: 0.6, vol: 0.35 });
  },
  block: () => {
    tone(320, 0.08, { type: 'square', vol: 0.08 });
    hiss(0.08, { freq: 3500, q: 3, vol: 0.2 });
  },
  wisp: () => {
    [880, 1175, 1568].forEach((f, i) => tone(f, 0.3, { vol: 0.07, delay: i * 0.05 }));
  },
  turn: () => {
    tone(523, 0.6, { vol: 0.1 });
    tone(784, 0.6, { vol: 0.06, delay: 0.08 });
  },
  enemyTurn: () => tone(196, 0.4, { type: 'triangle', vol: 0.12, slide: 0.8 }),
  deny: () => tone(150, 0.12, { type: 'square', vol: 0.06 }),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, { vol: 0.12, delay: i * 0.1 })),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.6, { type: 'triangle', vol: 0.12, delay: i * 0.15 })),
  coin: () => {
    tone(1319, 0.1, { type: 'square', vol: 0.05 });
    tone(1760, 0.2, { type: 'square', vol: 0.05, delay: 0.07 });
  },
  /** One card flicked off the draw pile. */
  draw: (delay = 0) => hiss(0.07, { freq: 4200, q: 1.2, vol: 0.12, delay }),
  /** A card slid onto the discard pile. */
  discard: (delay = 0) => hiss(0.09, { freq: 1800, q: 0.9, vol: 0.1, delay }),
  /** Riffle: a burst of short flicks. */
  shuffle: () => {
    for (let i = 0; i < 9; i++) hiss(0.04, { freq: 3000 + (i % 3) * 600, q: 1.5, vol: 0.09, delay: i * 0.035 });
  },
  /** Energy lantern refilled. */
  refill: () => {
    tone(392, 0.18, { type: 'triangle', vol: 0.08 });
    tone(587, 0.25, { type: 'triangle', vol: 0.07, delay: 0.06 });
  },
  kill: () => {
    tone(90, 0.5, { type: 'sawtooth', vol: 0.12, slide: 0.4 });
    hiss(0.4, { freq: 700, q: 0.5, vol: 0.3 });
  },
  heal: () => [523, 659, 784].forEach((f, i) => tone(f, 0.4, { vol: 0.08, delay: i * 0.07 })),
};

export function buzz(ms: number) {
  if (muted) return;
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* unsupported */
  }
}
