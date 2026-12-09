import type { Difficulty } from './config';

export const ROUND_LEVELS: Difficulty[] = ['easy', 'medium', 'hard'];
export const SPIDER: Record<Difficulty, { min: number; max: number; zone: number; period: number; cooldown: number; bpm: number; fakeouts: number }> = {
  easy: { min: 11000, max: 15000, zone: 0.42, period: 1500, cooldown: 700, bpm: 100, fakeouts: 0 },
  medium: { min: 8000, max: 18000, zone: 0.3, period: 1200, cooldown: 550, bpm: 128, fakeouts: 0 },
  hard: { min: 6000, max: 20000, zone: 0.22, period: 950, cooldown: 450, bpm: 160, fakeouts: 3 },
};
/** The throw meter swings 0 → 1 → 0. A throw lands only near the middle. */
export const meter = (ms: number, period: number) => {
  const p = (ms % period) / period;
  return p < 0.5 ? p * 2 : 2 - p * 2;
};
export const inZone = (ms: number, level: Difficulty) => Math.abs(meter(ms, SPIDER[level].period) - 0.5) <= SPIDER[level].zone / 2;
