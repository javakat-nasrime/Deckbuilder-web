/**
 * Animation speed setting. Combat timings (JS waits, Web Animations) multiply
 * by `speedFactor()`; CSS animations in motion.css read the `--spd` variable.
 */
export type Speed = 'normal' | 'fast' | 'fastest';
export const SPEEDS: Speed[] = ['normal', 'fast', 'fastest'];
export const SPEED_LABEL: Record<Speed, string> = { normal: 'Normal', fast: 'Fast', fastest: 'Fastest' };
const FACTOR: Record<Speed, number> = { normal: 1, fast: 0.6, fastest: 0.35 };
const KEY = 'lamplighter.speed';

let current: Speed = 'normal';
try {
  const v = localStorage.getItem(KEY) as Speed | null;
  if (v && v in FACTOR) current = v;
} catch {
  /* storage blocked */
}
apply();

function apply() {
  if (typeof document !== 'undefined') document.documentElement.style.setProperty('--spd', String(FACTOR[current]));
}

export const getSpeed = () => current;
export const speedFactor = () => FACTOR[current];
export function setSpeed(s: Speed) {
  current = s;
  apply();
  try {
    localStorage.setItem(KEY, s);
  } catch {
    /* storage blocked */
  }
}
