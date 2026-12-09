import { ZTYPE, type Difficulty } from './config';

const SHORT = 'sun cat map fox sky ice jam owl bee gem ink key log nap oak pie rum tea van web zip ant bat cup dew elk fig gum hat ivy'.split(' ');
const MID = 'rocket planet comet orbit galaxy meteor nebula photon quasar pulsar saturn cosmic lunar solar engine shield laser turbo violet candy puzzle kitten banana pillow cuddle sunset marble wizard dragon castle'.split(' ');
const LONG = 'asteroid starlight gravity telescope spaceship adventure butterfly chocolate fireworks moonlight satellite hurricane pineapple sunflower raspberry lighthouse waterfall honeymoon snowflake trampoline'.split(' ');
const BOSS = ['intergalactic', 'constellation', 'thunderstorm', 'extraordinary', 'marshmallow', 'supernova explosion', 'together forever', 'kaleidoscope'].map((w) => w.replace(/ /g, ''));

export type Kind = 'basic' | 'fast' | 'armored' | 'boss';
export interface Enemy { id: number; kind: Kind; words: string[]; spawn: number; travel: number; x: number }

/** Both players get this exact schedule, each on their own battlefield. */
export function makeWave(rng: () => number): Enemy[] {
  const out: Enemy[] = [];
  let t = 800, id = 0, nextBoss = 28000, lastX = 0.5;
  const used: string[] = [];
  const pick = (list: string[]) => {
    // Avoid two live words with the same first letter, so targeting stays obvious.
    let w = list[Math.floor(rng() * list.length)];
    for (let i = 0; i < 12 && used.slice(-4).some((u) => u[0] === w[0]); i++) w = list[Math.floor(rng() * list.length)];
    used.push(w);
    return w;
  };
  while (t < ZTYPE.seconds * 1000 - 4000) {
    const ramp = t / (ZTYPE.seconds * 1000);
    let kind: Kind = 'basic';
    const roll = rng();
    if (t >= nextBoss) { kind = 'boss'; nextBoss += ramp > 0.5 ? 24000 : 32000; }
    else if (ramp > 0.15 && roll < 0.2) kind = 'fast';
    else if (ramp > 0.3 && roll > 0.82) kind = 'armored';
    const words = kind === 'boss' ? [pick(BOSS)] : kind === 'armored' ? [pick(MID), pick(SHORT)] : [pick(kind === 'fast' ? SHORT : rng() < ramp * 0.6 ? LONG : rng() < 0.3 + ramp ? MID : SHORT)];
    let x = 0.12 + rng() * 0.76;
    if (Math.abs(x - lastX) < 0.25) x = lastX > 0.5 ? x * 0.5 + 0.1 : x * 0.5 + 0.4;
    lastX = x;
    const base = 12000 - ramp * 4500;
    out.push({ id: id++, kind, words, spawn: Math.round(t), travel: Math.round(base * (kind === 'fast' ? 0.65 : kind === 'boss' ? 1.7 : kind === 'armored' ? 1.25 : 1)), x });
    t += (3000 - ramp * 1500) * (0.8 + rng() * 0.4) * (kind === 'boss' ? 1.6 : 1);
  }
  return out;
}

export interface ZPlayer { score: number; health: number; combo: number; best: number; hits: number; misses: number; kills: number; dead: number[]; target: number | null; word: number; typed: number; targetAt: number }
export const newZPlayer = (): ZPlayer => ({ score: 0, health: ZTYPE.health, combo: 0, best: 0, hits: 0, misses: 0, kills: 0, dead: [], target: null, word: 0, typed: 0, targetAt: 0 });
export const accuracy = (p: ZPlayer) => (p.hits + p.misses ? Math.round((p.hits / (p.hits + p.misses)) * 100) : 100);
export const levelAt = (t: number) => 1 + Math.floor(t / 18000);

export const alive = (p: ZPlayer, wave: Enemy[], t: number) => wave.filter((e) => e.spawn <= t && !p.dead.includes(e.id));

/** Enemies that reach the ship cost health. */
export function advance(p: ZPlayer, wave: Enemy[], t: number) {
  for (const e of alive(p, wave, t)) {
    if (t < e.spawn + e.travel || p.health <= 0) continue;
    p.dead.push(e.id);
    p.health -= e.kind === 'boss' ? 2 : 1;
    p.combo = 0;
    if (p.target === e.id) p.target = null;
  }
  if (p.health < 0) p.health = 0;
}

/** Applies one keystroke. Returns the id of an enemy hit by a finished word, else null. */
export function typeKey(p: ZPlayer, wave: Enemy[], key: string, t: number): number | null {
  advance(p, wave, t);
  if (p.health <= 0) return null;
  let e = p.target === null ? undefined : wave[p.target];
  if (!e) {
    e = alive(p, wave, t).filter((x) => x.words[0][0] === key).sort((a, b) => a.spawn + a.travel - (b.spawn + b.travel))[0];
    if (!e) { p.misses++; p.combo = 0; return null; }
    p.target = e.id; p.word = 0; p.typed = 0; p.targetAt = t;
  }
  const word = e.words[p.word];
  if (word[p.typed] !== key) { p.misses++; p.combo = 0; return null; }
  p.hits++; p.typed++;
  if (p.typed < word.length) return null;
  if (p.word + 1 < e.words.length) { p.word++; p.typed = 0; return e.id; }
  const letters = e.words.join('').length;
  const speed = Math.max(0, Math.round(50 - (t - p.targetAt) / (letters * 12)));
  p.combo++; p.kills++;
  p.best = Math.max(p.best, p.combo);
  p.score += Math.round((100 + letters * 10 + speed + (e.kind === 'boss' ? 500 : 0)) * (1 + Math.min(p.combo, 20) * 0.05));
  p.dead.push(e.id);
  p.target = null;
  return e.id;
}

export const BOT_TYPING: Record<Difficulty, { msPerKey: number; error: number; reaction: number }> = {
  easy: { msPerKey: 480, error: 0.09, reaction: 1500 },
  medium: { msPerKey: 330, error: 0.05, reaction: 900 },
  hard: { msPerKey: 220, error: 0.025, reaction: 500 },
};
