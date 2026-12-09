// Authoritative game runners. Clients only send intentions; every outcome is decided here.
import { randomInt } from 'node:crypto';
import { SPELL, ZTYPE, type Difficulty, type GameType } from '../shared/config';
import * as S from '../shared/spell';
import * as K from '../shared/kart';
import * as Z from '../shared/ztype';
import { ROUND_LEVELS, SPIDER, blocker } from '../shared/spider';

const rng = () => randomInt(0, 2 ** 32) / 2 ** 32;
export type Seat = 0 | 1;
export interface Outcome { winner: Seat | null; scores: [number, number]; detail: unknown }
export interface Ctx {
  send(seat: Seat, data: any): void;
  all(data: any): void;
  end(o: Outcome): void;
  save(state: unknown): void;
}
export interface Options { difficulty: Difficulty; robot: boolean; track?: number; length?: K.RaceLength; saved?: any }

export abstract class Match {
  paused = false;
  done = false;
  private timers = new Set<{ left: number; at: number; handle?: NodeJS.Timeout; fn: () => void }>();
  private pausedAt = 0;
  private pausedTotal = 0;
  constructor(protected ctx: Ctx, protected opt: Options) {}
  /** Match clock that stops while paused. */
  now() { return (this.paused ? this.pausedAt : Date.now()) - this.pausedTotal; }
  protected after(ms: number, fn: () => void) {
    const t = { left: ms, at: Date.now(), fn } as { left: number; at: number; handle?: NodeJS.Timeout; fn: () => void };
    this.timers.add(t);
    if (!this.paused) this.arm(t);
    return () => { clearTimeout(t.handle); this.timers.delete(t); };
  }
  private arm(t: { left: number; at: number; handle?: NodeJS.Timeout; fn: () => void }) {
    t.at = Date.now();
    t.handle = setTimeout(() => { this.timers.delete(t); if (!this.done) t.fn(); }, t.left);
  }
  pause() {
    if (this.paused || this.done) return;
    this.pausedAt = Date.now();
    this.paused = true;
    for (const t of this.timers) { clearTimeout(t.handle); t.left = Math.max(0, t.left - (Date.now() - t.at)); }
  }
  resume() {
    if (!this.paused || this.done) return;
    this.pausedTotal += Date.now() - this.pausedAt;
    this.paused = false;
    for (const t of this.timers) this.arm(t);
  }
  dispose() { this.done = true; for (const t of this.timers) clearTimeout(t.handle); this.timers.clear(); }
  protected finish(o: Outcome) {
    if (this.done) return;
    this.dispose();
    this.ctx.end(o);
  }
  abstract start(): void;
  abstract input(seat: Seat, msg: any): void;
  /** Full picture for a (re)connecting player. */
  abstract snapshot(seat: Seat): any;
}

class SpellMatch extends Match {
  state: S.SpellState = this.opt.saved ?? S.newSpellState(rng);
  private deadline = 0;
  private cancel = () => {};
  private busy = false;

  start() { this.nextTurn(); }
  private view() { return { t: 'spell', state: { ...this.state, fx: [] }, left: Math.max(0, this.deadline - this.now()) }; }
  snapshot() { return this.view(); }
  /** Sends the new state with the animations that have not been sent yet. */
  private broadcast(steps?: S.Step[]) { this.ctx.all({ ...this.view(), steps, fx: (this.state.fx ?? []).splice(0) }); }
  private nextTurn(steps?: S.Step[]) {
    const animate = steps ? Math.min(3500, steps.length * 450) : 0;
    this.deadline = this.now() + SPELL.turnSeconds * 1000 + animate;
    this.cancel();
    this.cancel = this.after(SPELL.turnSeconds * 1000 + animate, () => { S.skipTurn(this.state, rng); this.settle(); });
    this.ctx.save(this.state);
    this.broadcast(steps);
    if (this.opt.robot && this.state.turn === 1) {
      this.busy = true;
      this.after(animate + 1100, () => this.botTurn());
    }
  }
  private settle(steps?: S.Step[]) {
    if (this.state.winner === null) return this.nextTurn(steps);
    const f = this.state.fighters;
    this.broadcast(steps);
    this.finish({ winner: this.state.winner, scores: [f[0].damageDealt, f[1].damageDealt], detail: { damage: [f[0].damageDealt, f[1].damageDealt], healed: [f[0].healed, f[1].healed], turns: this.state.turnCount } });
  }
  private botTurn() {
    this.busy = false;
    const me = this.state.fighters[1];
    const level = this.opt.difficulty;
    if (level !== 'easy' || rng() < 0.4) {
      if (me.hp < 45) S.drinkPotion(this.state, 'health') || S.drinkPotion(this.state, 'shield');
      else if (me.mana < 10) S.drinkPotion(this.state, 'mana');
    }
    S.castBurst(this.state);
    if (this.state.winner !== null) return this.settle();
    const [a, b] = S.botMove(this.state, level, rng);
    this.settle(S.playMove(this.state, a, b, rng)!);
  }
  input(seat: Seat, m: any) {
    // turnCount makes a repeated or late message harmless.
    if (this.paused || this.busy || seat !== this.state.turn || m.turn !== this.state.turnCount) return;
    if (m.a === 'swap') {
      const steps = S.playMove(this.state, m.from, m.to, rng);
      if (steps) this.settle(steps); else this.ctx.send(seat, { t: 'invalid' });
    } else if (m.a === 'potion' ? S.drinkPotion(this.state, m.potion) : m.a === 'burst' && S.castBurst(this.state)) {
      if (this.state.winner !== null) return this.settle();
      this.ctx.save(this.state);
      this.broadcast();
    }
  }
}

class KartMatch extends Match {
  private track = K.TRACKS[this.opt.track ?? 0] ?? K.TRACKS[0];
  private laps = K.LAPS[this.opt.length ?? 'short'] ?? 1;
  private karts: [K.Kart, K.Kart] = [K.startKart(this.track, 0), K.startKart(this.track, 1)];
  private inputs: [K.Input, K.Input] = [{ left: false, right: false, gas: false }, { left: false, right: false, gas: false }];
  private startAt = 0;
  private simulated = 0;
  private loop?: NodeJS.Timeout;
  private ticks = 0;
  private firstFinish: number | null = null;

  start() {
    this.startAt = this.now() + 3500;
    this.ctx.all(this.snapshot());
    this.loop = setInterval(() => this.tick(), 1000 / 30);
  }
  snapshot() {
    return { t: 'kart', track: K.TRACKS.indexOf(this.track), laps: this.laps, countdown: this.startAt - this.now(), karts: this.karts, time: Math.max(0, this.now() - this.startAt) };
  }
  dispose() { clearInterval(this.loop); super.dispose(); }
  private tick() {
    if (this.paused || this.done) return;
    const time = this.now() - this.startAt;
    if (time < 0) return;
    while (this.simulated + K.STEP * 1000 <= time && !this.done) {
      this.simulated += K.STEP * 1000;
      if (this.opt.robot) this.inputs[1] = K.botInput(this.karts[1], this.track, this.opt.difficulty, this.simulated / 1000);
      this.karts.forEach((k, i) => K.stepKart(k, this.inputs[i], this.track, this.laps, this.simulated));
      K.collide(this.karts[0], this.karts[1]);
    }
    if (++this.ticks % 2 === 0) this.ctx.all({ t: 'karts', karts: this.karts, time: this.simulated });
    const done = this.karts.map((k) => k.finished);
    if (this.firstFinish === null && done.some((f) => f !== null)) this.firstFinish = this.simulated;
    // The slower driver gets 20 seconds to finish; nobody waits forever.
    const timeout = this.firstFinish !== null && this.simulated - this.firstFinish > 20000;
    if (done.every((f) => f !== null) || timeout || this.simulated > this.laps * 120000) {
      const key = (i: number) => this.karts[i].finished ?? 1e9 - K.progress(this.karts[i], this.track);
      const winner = key(0) === key(1) ? null : ((key(0) < key(1) ? 0 : 1) as Seat);
      this.ctx.all({ t: 'karts', karts: this.karts, time: this.simulated });
      this.finish({ winner, scores: [done[0] ? Math.round(done[0]) : 0, done[1] ? Math.round(done[1]) : 0], detail: { times: done, laps: this.karts.map((k) => k.lapTimes) } });
    }
  }
  input(seat: Seat, m: any) {
    if (m.a === 'drive') this.inputs[seat] = { left: !!m.left, right: !!m.right, gas: !!m.gas };
  }
}

class SpiderMatch extends Match {
  private round = 0;
  private scores: [number, number] = [0, 0];
  private holder: Seat = (randomInt(2) as Seat);
  private phase: 'countdown' | 'playing' | 'result' = 'countdown';
  private roundStart = 0;
  private crashes = 0;
  private crashed = 0;
  private stunnedUntil = 0;
  private passes = 0;
  private fake = false;
  private loser: Seat | null = null;
  private cancels: (() => void)[] = [];

  start() { this.countdown(); }
  private get level() { return ROUND_LEVELS[this.round]; }
  // The stop time is deliberately absent: no client, and no robot logic, ever reads it.
  snapshot() {
    return { t: 'spider', phase: this.phase, round: this.round, level: this.level, holder: this.holder, scores: this.scores, passes: this.passes, clock: this.phase === 'playing' ? this.now() - this.roundStart : 0, crashes: this.crashes, crashed: this.crashed, stunned: Math.max(0, this.stunnedUntil - this.now()), fake: this.fake, loser: this.loser };
  }
  private push() { this.ctx.all(this.snapshot()); }
  private countdown() {
    this.phase = 'countdown';
    this.loser = null;
    this.push();
    this.after(3000, () => this.play());
  }
  private play() {
    const cfg = SPIDER[this.level];
    this.phase = 'playing';
    this.roundStart = this.now();
    this.catchSpider(this.holder);
    const length = cfg.min + rng() * (cfg.max - cfg.min);
    this.cancels = [this.after(length, () => this.stop())];
    for (let i = 0; i < cfg.fakeouts; i++)
      this.cancels.push(this.after(2000 + rng() * (length - 2500), () => {
        this.fake = true; this.push();
        this.cancels.push(this.after(350, () => { this.fake = false; this.push(); }));
      }));
  }
  private catchSpider(who: Seat) {
    this.holder = who;
    this.stunnedUntil = this.now() + SPIDER[this.level].cooldown;
    this.push();
    if (this.opt.robot && who === 1) this.botThrow(this.passes);
  }
  private botThrow(passes: number, wait?: number) {
    const level = this.opt.difficulty;
    this.after(wait ?? SPIDER[this.level].cooldown + { easy: 600, medium: 350, hard: 150 }[level] + rng() * 400, () => {
      if (this.phase !== 'playing' || this.holder !== 1 || this.passes !== passes) return;
      const at = this.now() - this.roundStart;
      // The robot watches the road like a person: usually it waits, sometimes it misjudges.
      if (blocker(this.level, at) >= 0 && rng() < { easy: 0.85, medium: 0.92, hard: 0.97 }[level]) return this.botThrow(passes, 120);
      this.attempt(1, at);
      if (this.holder === 1) this.botThrow(passes, SPIDER[this.level].stun + 100);
    });
  }
  /** A throw crosses the road: it either arrives or crashes into whatever is in the way. */
  private attempt(seat: Seat, at: number) {
    const hit = blocker(this.level, at);
    if (hit < 0) { this.passes++; return this.catchSpider((1 - seat) as Seat); }
    this.crashes++;
    this.crashed = hit;
    this.stunnedUntil = this.now() + SPIDER[this.level].stun;
    this.push();
  }
  private stop() {
    this.cancels.forEach((c) => c());
    this.phase = 'result';
    this.fake = false;
    this.loser = this.holder;
    this.scores[1 - this.holder]++;
    this.push();
    this.after(3500, () => {
      if (this.round === 2) {
        const [a, b] = this.scores;
        return this.finish({ winner: a === b ? null : a > b ? 0 : 1, scores: this.scores, detail: { passes: this.passes } });
      }
      this.round++;
      this.holder = this.loser!;
      this.countdown();
    });
  }
  input(seat: Seat, m: any) {
    if (m.a !== 'throw' || this.paused || this.phase !== 'playing' || seat !== this.holder || m.pass !== this.passes || this.now() < this.stunnedUntil) return;
    // What the player saw on the road, accepted only if it fits the server's clock.
    const elapsed = this.now() - this.roundStart;
    const at = typeof m.at === 'number' && m.at <= elapsed + 50 && m.at >= elapsed - 600 ? m.at : elapsed;
    this.attempt(seat, at);
  }
}

class ZMatch extends Match {
  private wave = Z.makeWave(rng);
  private players: [Z.ZPlayer, Z.ZPlayer] = [Z.newZPlayer(), Z.newZPlayer()];
  private last: [number, number] = [0, 0];
  private startAt = 0;
  private loop?: NodeJS.Timeout;
  private botNext = 0;
  private botTarget: number | null = null;
  private ticks = 0;

  start() {
    this.startAt = this.now() + 3000;
    this.ctx.all({ ...this.snapshot(0), players: this.players });
    this.loop = setInterval(() => this.tick(), 50);
  }
  private time() { return this.now() - this.startAt; }
  snapshot(_seat: Seat) { return { t: 'ztype', wave: this.wave, time: this.time(), players: this.players }; }
  dispose() { clearInterval(this.loop); super.dispose(); }
  private tick() {
    if (this.paused || this.done) return;
    const t = this.time();
    if (t < 0) return;
    // Allow a short grace so keys already in flight are judged at the time they were typed.
    this.players.forEach((p) => Z.advance(p, this.wave, t - 700));
    if (this.opt.robot) this.bot(t);
    if (++this.ticks % 8 === 0) this.ctx.all({ t: 'zscore', players: this.players, time: t });
    if (t >= ZTYPE.seconds * 1000 + 700 || this.players.every((p) => p.health <= 0)) {
      const [a, b] = this.players;
      this.ctx.all({ t: 'zscore', players: this.players, time: t });
      this.finish({ winner: a.score === b.score ? null : a.score > b.score ? 0 : 1, scores: [a.score, b.score], detail: { accuracy: this.players.map(Z.accuracy), combo: [a.best, b.best], kills: [a.kills, b.kills] } });
    }
  }
  private bot(t: number) {
    const cfg = Z.BOT_TYPING[this.opt.difficulty];
    const p = this.players[1];
    if (t < this.botNext || t > ZTYPE.seconds * 1000 || p.health <= 0) return;
    // Only enemies already on screen are visible to the robot.
    const visible = Z.alive(p, this.wave, t - cfg.reaction);
    const e = p.target !== null ? this.wave[p.target] : visible.sort((a, b) => a.spawn + a.travel - b.spawn - b.travel)[0];
    if (!e) { this.botTarget = null; return; }
    if (this.botTarget !== e.id) { this.botTarget = e.id; this.botNext = t + cfg.reaction / 2; return; }
    const right = e.words[p.target === null ? 0 : p.word][p.target === null ? 0 : p.typed];
    Z.typeKey(p, this.wave, rng() < cfg.error ? '#' : right, t);
    this.botNext = t + cfg.msPerKey * (0.7 + rng() * 0.6) * Math.max(0.75, 1 - t / 400000);
  }
  input(seat: Seat, m: any) {
    if (m.a !== 'key' || this.paused || typeof m.k !== 'string' || !/^[a-z]$/.test(m.k)) return;
    const now = this.time();
    const t = typeof m.at === 'number' ? Math.min(now, Math.max(m.at, now - 600)) : now;
    // Monotonic and no faster than a human can type, so scripted bursts are dropped.
    if (t < 0 || t > ZTYPE.seconds * 1000 || t < this.last[seat] + 25) return;
    this.last[seat] = t;
    Z.typeKey(this.players[seat], this.wave, m.k, t);
  }
}

const KINDS: Record<GameType, new (ctx: Ctx, opt: Options) => Match> = { spell: SpellMatch, kart: KartMatch, spider: SpiderMatch, ztype: ZMatch };
export const createMatch = (game: GameType, ctx: Ctx, opt: Options) => new KINDS[game](ctx, opt);
