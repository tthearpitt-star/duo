import type { Difficulty } from './config';

export type Pt = [number, number];
export interface Track { name: string; width: number; points: Pt[]; grass: string }

// Closed loops: a few control points smoothed with Catmull-Rom.
function smooth(c: Pt[], per = 12): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < c.length; i++) {
    const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((o) => c[(i + o + c.length) % c.length]);
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const f = (a: number, b: number, d: number, e: number) =>
        0.5 * (2 * b + (-a + d) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (-a + 3 * b - 3 * d + e) * t * t * t);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return out;
}
export const TRACKS: Track[] = [
  { name: 'Candy Oval', width: 150, grass: '#8fd694', points: smooth([[300, 200], [900, 180], [1200, 450], [950, 750], [350, 760], [100, 470]]) },
  { name: 'Bean Bend', width: 140, grass: '#9ad1d4', points: smooth([[200, 200], [700, 150], [1250, 250], [1200, 650], [850, 600], [650, 380], [450, 650], [150, 700], [90, 420]]) },
  { name: 'Twisty Peaks', width: 130, grass: '#c3b1e1', points: smooth([[200, 150], [600, 300], [1000, 120], [1350, 350], [1100, 550], [1350, 850], [850, 900], [650, 650], [350, 900], [100, 600], [300, 420]]) },
];
export const LAPS = { short: 1, medium: 3, long: 5 } as const;
export type RaceLength = keyof typeof LAPS;

export interface Kart { x: number; y: number; angle: number; speed: number; seg: number; checkpoint: number; lap: number; lapTimes: number[]; lapStart: number; finished: number | null }
export interface Input { left: boolean; right: boolean; gas: boolean }

const MAX = 330, ACCEL = 240, DRAG = 160, TURN = 2.7;
export const STEP = 1 / 30;

export function startKart(track: Track, seat: number): Kart {
  const [a, b] = [track.points[0], track.points[1]];
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const side = seat === 0 ? -1 : 1;
  return { x: a[0] - Math.sin(angle) * 32 * side, y: a[1] + Math.cos(angle) * 32 * side, angle, speed: 0, seg: 0, checkpoint: 0, lap: 0, lapTimes: [], lapStart: 0, finished: null };
}

export function nearest(track: Track, x: number, y: number) {
  let best = { seg: 0, dist: Infinity, px: 0, py: 0 };
  const p = track.points;
  for (let i = 0; i < p.length; i++) {
    const [ax, ay] = p[i], [bx, by] = p[(i + 1) % p.length];
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    const px = ax + dx * t, py = ay + dy * t;
    const dist = Math.hypot(x - px, y - py);
    if (dist < best.dist) best = { seg: i, dist, px, py };
  }
  return best;
}

/** One fixed physics step. Server and client both run this, so prediction matches. */
export function stepKart(k: Kart, input: Input, track: Track, laps: number, now: number) {
  const driving = input.gas && k.finished === null;
  k.speed = driving ? Math.min(MAX, k.speed + ACCEL * STEP) : Math.max(0, k.speed - DRAG * STEP);
  const grip = Math.min(1, k.speed / 90);
  k.angle += ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * TURN * grip * STEP;
  k.x += Math.cos(k.angle) * k.speed * STEP;
  k.y += Math.sin(k.angle) * k.speed * STEP;
  const n = nearest(track, k.x, k.y);
  const limit = track.width / 2 - 14;
  if (n.dist > limit) {
    k.x = n.px + ((k.x - n.px) / n.dist) * limit;
    k.y = n.py + ((k.y - n.py) / n.dist) * limit;
    k.speed *= 0.93;
  }
  k.seg = n.seg;
  if (k.finished !== null) return;
  // Checkpoints at each quarter must be hit in order, so cutting or reversing earns nothing.
  const quarter = Math.floor((n.seg / track.points.length) * 4);
  if (quarter === (k.checkpoint + 1) % 4) {
    k.checkpoint = quarter;
    if (quarter === 0) {
      k.lap++;
      k.lapTimes.push(now - k.lapStart);
      k.lapStart = now;
      if (k.lap >= laps) k.finished = now;
    }
  }
}

export function collide(a: Kart, b: Kart) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
  if (d >= 30 || d === 0) return;
  const push = (30 - d) / 2;
  a.x -= (dx / d) * push; a.y -= (dy / d) * push;
  b.x += (dx / d) * push; b.y += (dy / d) * push;
  a.speed *= 0.97; b.speed *= 0.97;
}

export const progress = (k: Kart, track: Track) => {
  const frac = k.checkpoint === 0 && k.seg > track.points.length / 2 ? 0 : k.seg / track.points.length;
  return k.lap + frac;
};

/** Robot driver: only steering and throttle, same physics and walls as a person. */
export function botInput(k: Kart, track: Track, level: Difficulty, t: number): Input {
  const look = { easy: 4, medium: 6, hard: 7 }[level];
  const target = track.points[(k.seg + look) % track.points.length];
  const wobble = Math.sin(t * 2.3) * { easy: 0.35, medium: 0.15, hard: 0.03 }[level];
  let diff = Math.atan2(target[1] - k.y, target[0] - k.x) + wobble - k.angle;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  const lift = { easy: 230, medium: 285, hard: 330 }[level];
  return { left: diff < -0.07, right: diff > 0.07, gas: k.speed < lift };
}
