import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../shared/spell';
import * as K from '../shared/kart';
import * as Z from '../shared/ztype';

let seed = 7;
const rng = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

test('spell: fresh boards have no matches and at least one move', () => {
  for (let i = 0; i < 50; i++) {
    const b = S.makeBoard(rng);
    assert.equal(S.findMatches(b).length, 0);
    assert.ok(S.validMoves(b).length);
  }
});
test('spell: invalid move keeps the turn; robot games finish', () => {
  for (const level of ['easy', 'medium', 'hard'] as const) {
    const s = S.newSpellState(rng);
    assert.equal(S.playMove(s, 0, 40, rng), null);
    assert.equal(s.turn, 0);
    let turns = 0;
    while (s.winner === null && turns++ < 500) {
      S.castBurst(s);
      if (s.winner !== null) break;
      const [a, b] = S.botMove(s, level, rng);
      assert.ok(S.playMove(s, a, b, rng));
    }
    assert.notEqual(s.winner, null);
    for (const f of s.fighters) assert.ok(f.hp >= 0 && f.hp <= 100 && f.mana <= 50);
  }
});
test('kart: every robot level finishes every track, harder is faster', () => {
  for (const track of K.TRACKS) {
    const times = (['easy', 'medium', 'hard'] as const).map((level) => {
      const k = K.startKart(track, 0);
      let t = 0;
      while (k.finished === null && t < 90000) { t += K.STEP * 1000; K.stepKart(k, K.botInput(k, track, level, t / 1000), track, 1, t); }
      assert.ok(k.finished, `${level} finishes ${track.name}`);
      return k.finished!;
    });
    console.log(track.name, times.map((t) => (t / 1000).toFixed(1)).join(' / '));
    assert.ok(times[2] < times[0]);
  }
});
test('kart: driving backwards over the line earns no lap', () => {
  const track = K.TRACKS[0];
  const k = K.startKart(track, 0);
  k.angle += Math.PI;
  for (let i = 0; i < 45; i++) K.stepKart(k, { left: false, right: false, gas: true }, track, 1, i * 33);
  assert.equal(k.lap, 0);
});
test('ztype: typing a word scores, wrong letters cost accuracy', () => {
  const wave = Z.makeWave(rng);
  const p = Z.newZPlayer();
  const t = wave[0].spawn + 10;
  Z.typeKey(p, wave, '#', t);
  [...wave[0].words[0]].forEach((c, i) => Z.typeKey(p, wave, c, t + 100 * (i + 1)));
  assert.equal(p.kills, 1);
  assert.ok(p.score > 100);
  assert.ok(Z.accuracy(p) < 100);
  Z.advance(p, wave, 90000);
  assert.equal(p.health, 0);
});

test('spider: every level has obstacles, and the road is clear often enough', async () => {
  const { SPIDER, blocker } = await import('../shared/spider');
  const counts: number[] = [];
  for (const level of ['easy', 'medium', 'hard'] as const) {
    let clear = 0, wait = 0, longest = 0;
    for (let ms = 0; ms < 60000; ms += 10) {
      if (blocker(level, ms) < 0) { clear++; wait = 0; } else longest = Math.max(longest, (wait += 10));
    }
    console.log(level, 'road clear', Math.round(clear / 60) + '%', 'longest block', longest + 'ms');
    assert.ok(clear / 6000 > 0.4 && longest < 1800);
    counts.push(SPIDER[level].obstacles.length);
  }
  assert.deepEqual(counts, [1, 2, 3]);
});
