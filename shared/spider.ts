import type { Difficulty } from './config';

export const ROUND_LEVELS: Difficulty[] = ['easy', 'medium', 'hard'];

/** Things driving along the road between the two players. `lane` is 0 (nearest the thrower) to 3. */
export interface Obstacle { kind: 'car' | 'truck' | 'barrel'; speed: number; offset: number; lane: number }
export const ROAD = { half: 3.4, block: 0.62, lanes: 4, laneW: 0.6 };
/** Centre of a lane across the road. */
export const laneZ = (lane: number) => (lane - (ROAD.lanes - 1) / 2) * ROAD.laneW;

// speed is road units per second (negative drives the other way); stun is how long a crash holds you.
export const SPIDER: Record<Difficulty, { min: number; max: number; cooldown: number; stun: number; bpm: number; fakeouts: number; guide: boolean; obstacles: Obstacle[] }> = {
  easy: { min: 11000, max: 15000, cooldown: 700, stun: 800, bpm: 100, fakeouts: 0, guide: true, obstacles: [{ kind: 'car', speed: 2.2, offset: 0, lane: 1 }, { kind: 'car', speed: -1.8, offset: 3.6, lane: 2 }] },
  medium: { min: 9000, max: 18000, cooldown: 550, stun: 1300, bpm: 128, fakeouts: 0, guide: false, obstacles: [{ kind: 'car', speed: 2.8, offset: 0, lane: 0 }, { kind: 'barrel', speed: -2.2, offset: 2.4, lane: 3 }, { kind: 'car', speed: -2.6, offset: 4.9, lane: 2 }] },
  hard: { min: 9000, max: 21000, cooldown: 450, stun: 2500, bpm: 160, fakeouts: 3, guide: false, obstacles: [{ kind: 'car', speed: 3.6, offset: 0, lane: 0 }, { kind: 'truck', speed: -2.4, offset: 2.0, lane: 1 }, { kind: 'barrel', speed: 3, offset: 4.2, lane: 2 }, { kind: 'car', speed: -3.2, offset: 1.1, lane: 3 }] },
};

/** Position along the road, from -half to +half, wrapping around. `ms` counts from the start of the round. */
export function obstacleX(o: Obstacle, ms: number) {
  const span = ROAD.half * 2;
  return ((((o.offset + (o.speed * ms) / 1000) % span) + span) % span) - ROAD.half;
}
/** Index of the obstacle in the throwing path at this moment, or -1 if the road is clear. */
export const blocker = (level: Difficulty, ms: number) => SPIDER[level].obstacles.findIndex((o) => Math.abs(obstacleX(o, ms)) < ROAD.block);
