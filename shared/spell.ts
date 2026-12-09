import { SPELL, type Difficulty } from './config';

export const SYMBOLS = ['fire', 'ice', 'lightning', 'heal', 'shield', 'poison', 'mana'] as const;
export type Sym = (typeof SYMBOLS)[number];
export type Potion = 'health' | 'shield' | 'mana';
export type Rng = () => number;

export interface Fighter {
  hp: number; mana: number; shield: number; poison: number; chilled: boolean;
  potions: Record<Potion, number>; cooldown: number; usedPotion: boolean;
  damageDealt: number; healed: number;
}
export type FxKind = Sym | 'burst' | 'poisonTick' | 'potion-health' | 'potion-shield' | 'potion-mana';
/** What just happened, so the client can animate it. `by` is the caster. */
export interface Fx { kind: FxKind; by: 0 | 1; amount: number; big: boolean; step?: number }
export interface SpellState { board: Sym[]; fighters: [Fighter, Fighter]; turn: 0 | 1; turnCount: number; log: string[]; winner: 0 | 1 | null; fx: Fx[] }
export interface Group { sym: Sym; cells: number[]; longest: number; cross: boolean }
export interface Step { board: Sym[]; cleared: number[]; labels: string[] }

const N = SPELL.size;
const pick = (rng: Rng) => SYMBOLS[Math.floor(rng() * SYMBOLS.length)];

/** Straight runs of 3+, merged when they share a tile (that is what makes L and T shapes). */
export function findMatches(board: (Sym | null)[]): Group[] {
  const runs: { sym: Sym; cells: number[]; horizontal: boolean }[] = [];
  for (const horizontal of [true, false]) {
    for (let a = 0; a < N; a++) {
      let run: number[] = [];
      for (let b = 0; b <= N; b++) {
        const i = b === N ? -1 : horizontal ? a * N + b : b * N + a;
        if (i >= 0 && run.length && board[i] === board[run[0]]) run.push(i);
        else {
          if (run.length >= 3 && board[run[0]]) runs.push({ sym: board[run[0]]!, cells: run, horizontal });
          run = i >= 0 ? [i] : [];
        }
      }
    }
  }
  const groups: (Group & { dirs: Set<boolean> })[] = [];
  for (const r of runs) {
    const hit = groups.find((g) => g.sym === r.sym && r.cells.some((c) => g.cells.includes(c)));
    if (hit) {
      hit.cells = [...new Set([...hit.cells, ...r.cells])];
      hit.longest = Math.max(hit.longest, r.cells.length);
      hit.dirs.add(r.horizontal);
      hit.cross = hit.dirs.size === 2;
    } else groups.push({ sym: r.sym, cells: [...r.cells], longest: r.cells.length, cross: false, dirs: new Set([r.horizontal]) });
  }
  return groups.map(({ dirs: _d, ...g }) => g);
}

export const adjacent = (a: number, b: number) =>
  a >= 0 && b >= 0 && a < N * N && b < N * N && Math.abs((a % N) - (b % N)) + Math.abs(Math.floor(a / N) - Math.floor(b / N)) === 1;

export function swapped<T>(board: T[], a: number, b: number): T[] {
  const copy = board.slice();
  [copy[a], copy[b]] = [copy[b], copy[a]];
  return copy;
}

export function validMoves(board: Sym[]): [number, number][] {
  const moves: [number, number][] = [];
  for (let i = 0; i < N * N; i++)
    for (const j of [i + 1, i + N]) if (adjacent(i, j) && findMatches(swapped(board, i, j)).length) moves.push([i, j]);
  return moves;
}

export function makeBoard(rng: Rng): Sym[] {
  for (;;) {
    const board: Sym[] = [];
    for (let i = 0; i < N * N; i++) {
      let s: Sym;
      do s = pick(rng);
      while ((i % N >= 2 && board[i - 1] === s && board[i - 2] === s) || (i >= 2 * N && board[i - N] === s && board[i - 2 * N] === s));
      board.push(s);
    }
    if (validMoves(board).length) return board;
  }
}

const fighter = (): Fighter => ({
  hp: SPELL.maxHp, mana: SPELL.startMana, shield: 0, poison: 0, chilled: false,
  potions: { health: SPELL.potions.uses, shield: SPELL.potions.uses, mana: SPELL.potions.uses },
  cooldown: 0, usedPotion: false, damageDealt: 0, healed: 0,
});
export const newSpellState = (rng: Rng): SpellState => ({ board: makeBoard(rng), fighters: [fighter(), fighter()], turn: 0, turnCount: 1, log: [], winner: null, fx: [] });

function hurt(s: SpellState, target: 0 | 1, amount: number) {
  const f = s.fighters[target];
  const blocked = Math.min(f.shield, amount);
  f.shield -= blocked;
  const dealt = Math.min(f.hp, amount - blocked);
  f.hp -= dealt;
  s.fighters[1 - target].damageDealt += dealt;
  if (f.hp <= 0 && s.winner === null) s.winner = (1 - target) as 0 | 1;
  return dealt;
}
function heal(f: Fighter, amount: number) {
  const got = Math.min(amount, SPELL.maxHp - f.hp);
  f.hp += got;
  f.healed += got;
  return got;
}

const fx = (s: SpellState, kind: FxKind, amount: number, big = false, step?: number, by: 0 | 1 = s.turn) => { (s.fx ??= []).push({ kind, by, amount, big, step }); };

function applyGroup(s: SpellState, g: Group, cells: number, power: number, step: number): string {
  const me = s.fighters[s.turn];
  const foe = (1 - s.turn) as 0 | 1;
  const boost = g.longest >= 5 ? 2.2 : g.longest === 4 ? 1.5 : 1;
  const amount = (per: number) => Math.round(per * cells * boost * power);
  const tag = g.longest >= 5 ? 'MEGA ' : g.cross ? 'AREA ' : g.longest === 4 ? 'Super ' : '';
  const done = (value: number, text: string) => { fx(s, g.sym, value, boost > 1 || g.cross, step); return `${tag}${text}`; };
  switch (g.sym) {
    case 'fire': { const v = hurt(s, foe, amount(SPELL.damage.fire)); return done(v, `Fire: ${v} damage`); }
    case 'lightning': { const v = hurt(s, foe, amount(SPELL.damage.lightning)); return done(v, `Lightning: ${v} damage`); }
    case 'ice': { s.fighters[foe].chilled = true; const v = hurt(s, foe, amount(SPELL.damage.ice)); return done(v, `Ice: ${v} damage + chill`); }
    case 'heal': { const v = heal(me, amount(SPELL.heal)); return done(v, `Heal: +${v} HP`); }
    case 'shield': { const v = amount(SPELL.shield); me.shield = Math.min(SPELL.maxShield, me.shield + v); return done(v, `Shield: +${v}`); }
    case 'poison': s.fighters[foe].poison = SPELL.poisonTurns + (boost > 1 ? 1 : 0); return done(0, 'Poison applied');
    case 'mana': { const v = amount(SPELL.mana); me.mana = Math.min(SPELL.maxMana, me.mana + v); return done(v, `Mana: +${v}`); }
  }
}

function collapse(board: (Sym | null)[], rng: Rng): Sym[] {
  for (let c = 0; c < N; c++) {
    const kept: Sym[] = [];
    for (let r = N - 1; r >= 0; r--) if (board[r * N + c]) kept.push(board[r * N + c]!);
    for (let r = N - 1, k = 0; r >= 0; r--, k++) board[r * N + c] = kept[k] ?? pick(rng);
  }
  return board as Sym[];
}

function endTurn(s: SpellState, rng: Rng) {
  s.fighters[s.turn].chilled = false;
  s.turn = (1 - s.turn) as 0 | 1;
  s.turnCount++;
  const next = s.fighters[s.turn];
  next.usedPotion = false;
  if (next.cooldown > 0) next.cooldown--;
  if (next.poison > 0) {
    next.poison--;
    const v = hurt(s, s.turn, SPELL.poisonPerTurn);
    fx(s, 'poisonTick', v, false, undefined, (1 - s.turn) as 0 | 1);
    s.log.push(`Poison: ${v} damage`);
  }
  if (!validMoves(s.board).length) { s.board = makeBoard(rng); s.log.push('Board reshuffled'); }
  s.log = s.log.slice(-6);
}

/** Returns null for an illegal move, which costs nothing. */
export function playMove(s: SpellState, a: number, b: number, rng: Rng): Step[] | null {
  if (s.winner !== null || !Number.isInteger(a) || !Number.isInteger(b) || !adjacent(a, b)) return null;
  let board: Sym[] = swapped(s.board, a, b);
  let groups = findMatches(board);
  if (!groups.length) return null;
  const steps: Step[] = [{ board: board.slice(), cleared: [], labels: [] }];
  const power = s.fighters[s.turn].chilled ? SPELL.chill : 1;
  for (let depth = 0; groups.length && depth < 20 && s.winner === null; depth++) {
    const cleared = new Set<number>();
    const labels: string[] = [];
    for (const g of groups) {
      g.cells.forEach((c) => cleared.add(c));
      let count = g.cells.length;
      if (g.cross) {
        // L/T matches also blast the 3x3 around their middle.
        const mid = g.cells[Math.floor(g.cells.length / 2)];
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          const r = Math.floor(mid / N) + dr, c = (mid % N) + dc;
          if (r >= 0 && r < N && c >= 0 && c < N && !cleared.has(r * N + c)) { cleared.add(r * N + c); count++; }
        }
      }
      labels.push(applyGroup(s, g, count, power, depth + 1));
    }
    const holes: (Sym | null)[] = board.slice();
    cleared.forEach((c) => (holes[c] = null));
    board = collapse(holes, rng);
    steps.push({ board: board.slice(), cleared: [...cleared], labels });
    s.log.push(...labels);
    groups = findMatches(board);
  }
  s.board = board;
  if (s.winner === null) endTurn(s, rng);
  s.log = s.log.slice(-6);
  return steps;
}

export const skipTurn = (s: SpellState, rng: Rng) => { s.log.push('Turn timed out'); endTurn(s, rng); };

export function drinkPotion(s: SpellState, p: Potion): boolean {
  const f = s.fighters[s.turn];
  if (s.winner !== null || !['health', 'shield', 'mana'].includes(p) || f.usedPotion || f.cooldown > 0 || f.potions[p] <= 0) return false;
  f.potions[p]--;
  f.usedPotion = true;
  f.cooldown = SPELL.potions.cooldown;
  if (p === 'health') heal(f, SPELL.potions.health);
  if (p === 'shield') f.shield = Math.min(SPELL.maxShield, f.shield + SPELL.potions.shield);
  if (p === 'mana') f.mana = Math.min(SPELL.maxMana, f.mana + SPELL.potions.mana);
  fx(s, `potion-${p}`, SPELL.potions[p]);
  s.log = [...s.log, `Used ${p} potion`].slice(-6);
  return true;
}

export function castBurst(s: SpellState): boolean {
  const f = s.fighters[s.turn];
  if (s.winner !== null || f.mana < SPELL.burst.cost) return false;
  f.mana -= SPELL.burst.cost;
  const v = hurt(s, (1 - s.turn) as 0 | 1, SPELL.burst.damage);
  fx(s, 'burst', v, true);
  s.log = [...s.log, `Arcane Burst: ${v} damage`].slice(-6);
  return true;
}

/** Robot: scores only the immediate match, so it never peeks at the tiles still to fall. */
export function botMove(s: SpellState, level: Difficulty, rng: Rng): [number, number] {
  const me = s.fighters[s.turn];
  const low = me.hp < 40;
  const weight: Record<Sym, number> = {
    fire: 3, lightning: 4, ice: 2.5, poison: s.fighters[1 - s.turn].poison ? 0.5 : 3,
    heal: low ? 7 : me.hp < SPELL.maxHp ? 1.5 : 0.1, shield: low ? 5 : 1.5, mana: me.mana < SPELL.maxMana ? 2 : 0.1,
  };
  const ranked = validMoves(s.board)
    .map(([a, b]) => ({ a, b, score: findMatches(swapped(s.board, a, b)).reduce((t, g) => t + weight[g.sym] * g.cells.length * (g.longest >= 4 || g.cross ? 1.7 : 1), 0) }))
    .sort((x, y) => y.score - x.score);
  const smart = { easy: 0.2, medium: 0.55, hard: 0.85 }[level];
  const m = rng() < smart ? ranked[0] : ranked[Math.floor(rng() * ranked.length)];
  return [m.a, m.b];
}
