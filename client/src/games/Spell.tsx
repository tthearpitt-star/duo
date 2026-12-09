import { useEffect, useRef, useState } from 'react';
import { SPELL } from '../../../shared/config';
import { adjacent, swapped, type Potion, type SpellState, type Sym } from '../../../shared/spell';
import { move, subscribe } from '../net';
import { sfx } from '../audio';
import type { MatchInfo } from '../ui';

const LOOK: Record<Sym, [string, string]> = {
  fire: ['🔥', 'from-orange-400 to-red-500'], ice: ['❄️', 'from-cyan-200 to-sky-500'], lightning: ['⚡', 'from-yellow-200 to-amber-500'],
  heal: ['💚', 'from-emerald-200 to-emerald-500'], shield: ['🛡️', 'from-slate-200 to-slate-500'], poison: ['☠️', 'from-fuchsia-300 to-purple-700'], mana: ['💧', 'from-blue-300 to-indigo-600'],
};
const POTIONS: [Potion, string][] = [['health', '❤️‍🩹'], ['shield', '🛡️'], ['mana', '🧪']];

export default function Spell({ info }: { info: MatchInfo }) {
  const [state, setState] = useState<SpellState | null>(null);
  const [board, setBoard] = useState<Sym[]>([]);
  const [cleared, setCleared] = useState<number[]>([]);
  const [callout, setCallout] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const [left, setLeft] = useState(SPELL.turnSeconds);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const deadline = useRef(0);
  const timers = useRef<number[]>([]);
  const drag = useRef<{ i: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const unsub = subscribe((m, at) => {
      if (m.t === 'invalid') { sfx('bad'); setShake(true); setTimeout(() => setShake(false), 350); }
      if (m.t !== 'spell') return;
      deadline.current = at + m.left;
      timers.current.forEach(clearTimeout);
      timers.current = [];
      setSelected(null);
      setCleared([]);
      const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
      if (!m.steps) { setState(m.state); setBoard(m.state.board); setBusy(false); return; }
      // Replay the swap and each cascade, then reveal the new totals.
      setBusy(true);
      setBoard(m.steps[0].board);
      let t = 220;
      for (let i = 1; i < m.steps.length; i++) {
        const step = m.steps[i];
        later(t, () => { setCleared(step.cleared); setCallout(step.labels.join(' · ')); sfx('hit'); });
        later(t + 380, () => { setCleared([]); setBoard(step.board); });
        t += 450;
      }
      later(t, () => { setState(m.state); setBoard(m.state.board); setBusy(false); setCallout(''); });
    });
    const tick = setInterval(() => setLeft(Math.min(SPELL.turnSeconds, Math.max(0, Math.ceil((deadline.current - performance.now()) / 1000)))), 250);
    return () => { unsub(); clearInterval(tick); timers.current.forEach(clearTimeout); };
  }, []);

  if (!state) return <p className="m-auto">Shuffling spells…</p>;
  const mine = state.turn === info.seat && !busy && state.winner === null;
  const me = state.fighters[info.seat];
  const turn = state.turnCount;

  const swap = (from: number, to: number) => {
    if (!mine || !adjacent(from, to)) return;
    setSelected(null);
    move({ a: 'swap', from, to, turn });
  };
  const down = (i: number, e: React.PointerEvent) => {
    if (!mine) return;
    drag.current = { i, x: e.clientX, y: e.clientY };
    if (selected !== null && adjacent(selected, i)) { drag.current = null; swap(selected, i); }
    else setSelected(i);
  };
  const drift = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
    drag.current = null;
    const to = Math.abs(dx) > Math.abs(dy) ? d.i + Math.sign(dx) : d.i + Math.sign(dy) * SPELL.size;
    if (adjacent(d.i, to)) { setBoard(swapped(board, d.i, to)); setTimeout(() => setBoard((b) => (b === state.board ? b : state.board)), 600); swap(d.i, to); }
  };

  const fighter = (seat: 0 | 1) => {
    const f = state.fighters[seat];
    return (
      <div className={`card !p-2 flex-1 transition ${state.turn === seat ? 'ring-4 ring-yellow-300' : 'opacity-80'}`}>
        <div className="flex items-center gap-2 text-sm font-bold"><span className="text-2xl">{info.players[seat].avatar}</span><span className="truncate">{seat === info.seat ? 'You' : info.players[seat].username}</span></div>
        <div className="mt-1 h-3 overflow-hidden rounded-full bg-black/40"><div className="h-full bg-gradient-to-r from-rose-500 to-pink-400 transition-all" style={{ width: `${(f.hp / SPELL.maxHp) * 100}%` }} /></div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/40"><div className="h-full bg-sky-400 transition-all" style={{ width: `${(f.mana / SPELL.maxMana) * 100}%` }} /></div>
        <div className="mt-1 text-xs">{f.hp} HP · {f.mana} MP{f.shield ? ` · 🛡${f.shield}` : ''}{f.poison ? ` · ☠${f.poison}` : ''}{f.chilled ? ' · ❄' : ''}</div>
      </div>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex gap-2">{fighter(info.seat)}{fighter((1 - info.seat) as 0 | 1)}</div>
      <div className="flex justify-between text-sm font-bold" aria-live="polite">
        <span>{state.turn === info.seat ? '✨ Your turn' : `${info.players[state.turn].username}'s turn`}</span>
        <span className={left <= 5 ? 'text-rose-300' : ''}>⏱ {left}s</span>
      </div>
      <div className={`grid grid-cols-7 gap-1 rounded-3xl bg-black/30 p-2 ${shake ? 'shake' : ''}`} style={{ touchAction: 'none' }} onPointerMove={drift} onPointerUp={() => (drag.current = null)}>
        {board.map((s, i) => (
          <button key={i} aria-label={`${s} tile ${i + 1}`} data-tile={i} onPointerDown={(e) => { (e.target as Element).releasePointerCapture?.(e.pointerId); down(i, e); }}
            className={`aspect-square rounded-xl bg-gradient-to-br text-[clamp(1.1rem,7vw,1.9rem)] leading-none ${LOOK[s][1]} ${selected === i ? 'scale-110 ring-4 ring-white' : ''} ${cleared.includes(i) ? 'vanish' : ''}`}>
            {LOOK[s][0]}
          </button>
        ))}
      </div>
      <div className="h-5 text-center text-sm font-bold text-yellow-200">{callout}</div>
      <div className="grid grid-cols-4 gap-2">
        {POTIONS.map(([p, icon]) => (
          <button key={p} className="btn-soft !px-1 !py-2 text-xs" disabled={!mine || me.usedPotion || me.cooldown > 0 || !me.potions[p]} onClick={() => move({ a: 'potion', potion: p, turn })}>
            <div className="text-xl">{icon}</div>{p} ×{me.potions[p]}
          </button>
        ))}
        <button className="btn !px-1 !py-2 text-xs" disabled={!mine || me.mana < SPELL.burst.cost} onClick={() => move({ a: 'burst', turn })}><div className="text-xl">💥</div>Burst {SPELL.burst.cost}MP</button>
      </div>
      {me.cooldown > 0 && <div className="text-center text-xs opacity-70">Potions ready in {me.cooldown} turn(s)</div>}
      <div className="min-h-0 flex-1 overflow-auto text-xs opacity-70">{[...state.log].reverse().map((l, i) => <div key={i}>{l}</div>)}</div>
    </div>
  );
}
