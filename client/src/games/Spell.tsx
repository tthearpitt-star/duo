import { useEffect, useRef, useState } from 'react';
import { SPELL } from '../../../shared/config';
import { createBattle } from '../three/battle';
import { THEMES } from '../three/themes';
import { adjacent, swapped, type Fx, type Potion, type SpellState, type Sym } from '../../../shared/spell';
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
  const host = useRef<HTMLDivElement>(null);
  const arena = useRef<ReturnType<typeof createBattle> | null>(null);

  // Declared first so the arena exists before the first message is replayed.
  useEffect(() => {
    try { arena.current = createBattle(host.current!, info.theme, [info.players[0].avatar, info.players[1].avatar], info.seat); }
    catch { arena.current = null; /* no WebGL: the game still plays without the 3D view */ }
    return () => { arena.current?.destroy(); arena.current = null; };
  }, [info]);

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
      const effects: Fx[] = m.fx ?? [];
      const reveal = () => {
        setState(m.state); setBoard(m.state.board); setBusy(false); setCallout('');
        m.state.fighters.forEach((f: SpellState['fighters'][0], i: 0 | 1) => arena.current?.status(i, f.shield, f.chilled, f.poison > 0));
      };
      const cast = (f: Fx) => { arena.current?.play(f); sfx(f.kind === 'poisonTick' ? 'bad' : 'hit'); };
      const end = () => { if (m.state.winner !== null) { arena.current?.finish(m.state.winner); sfx(m.state.winner === info.seat ? 'win' : 'lose'); } };
      const firstStep = effects.findIndex((f) => f.step !== undefined);
      // Potions and bursts happen before the swap, poison ticks after it.
      const before = effects.filter((f, i) => f.step === undefined && (firstStep < 0 || i < firstStep));
      const after = effects.filter((f, i) => f.step === undefined && firstStep >= 0 && i > firstStep);
      before.forEach((f, i) => later(i * 350, () => cast(f)));
      if (!m.steps) { reveal(); end(); return; }
      // Replay the swap and each cascade while the wizards act it out.
      setBusy(true);
      setBoard(m.steps[0].board);
      let t = 220 + before.length * 350;
      for (let i = 1; i < m.steps.length; i++) {
        const step = m.steps[i];
        later(t, () => { setCleared(step.cleared); setCallout(step.labels.join(' · ')); effects.filter((f) => f.step === i).forEach((f, n) => later(n * 200, () => cast(f))); });
        later(t + 380, () => { setCleared([]); setBoard(step.board); });
        t += 520;
      }
      later(t, () => { reveal(); after.forEach(cast); end(); });
    });
    const tick = setInterval(() => setLeft(Math.min(SPELL.turnSeconds, Math.max(0, Math.ceil((deadline.current - performance.now()) / 1000)))), 250);
    return () => { unsub(); clearInterval(tick); timers.current.forEach(clearTimeout); };
  }, [info.seat]);

  const mine = !!state && state.turn === info.seat && !busy && state.winner === null;
  const me = state?.fighters[info.seat];
  const turn = state?.turnCount;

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
    if (state && adjacent(d.i, to)) { setBoard(swapped(board, d.i, to)); setTimeout(() => setBoard((b) => (b === state.board ? b : state.board)), 600); swap(d.i, to); }
  };

  const fighter = (seat: 0 | 1, flip: boolean) => {
    const f = state!.fighters[seat];
    return (
      <div className={`w-[47%] rounded-2xl border-2 border-white bg-white/85 px-2 py-1 text-cocoa shadow-md ${state!.turn === seat ? 'ring-2 ring-[#ffb02e]' : ''}`}>
        <div className={`flex justify-between gap-1 text-[11px] font-bold leading-4 ${flip ? 'flex-row-reverse' : ''}`}>
          <span className="truncate">{seat === info.seat ? 'You' : info.players[seat].username}</span>
          <span className="whitespace-nowrap">{f.shield ? `🛡${f.shield} ` : ''}{f.poison ? `☠${f.poison} ` : ''}{f.chilled ? '❄ ' : ''}{f.hp} HP</span>
        </div>
        <div className={`flex h-2 overflow-hidden rounded-full bg-rose-100 ${flip ? 'justify-end' : ''}`}><div className="h-full bg-gradient-to-r from-[#f0527f] to-[#ff9ec2] transition-all duration-500" style={{ width: `${(f.hp / SPELL.maxHp) * 100}%` }} /></div>
        <div className={`mt-0.5 flex h-1.5 overflow-hidden rounded-full bg-sky-100 ${flip ? 'justify-end' : ''}`} title={`${f.mana} mana`}><div className="h-full bg-gradient-to-r from-[#4cb5f5] to-[#8fd8ff] transition-all duration-500" style={{ width: `${(f.mana / SPELL.maxMana) * 100}%` }} /></div>
      </div>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative min-h-[190px] flex-1">
        <div ref={host} className="absolute inset-0" />
        {state && me && (
          <>
            <div className="absolute inset-x-2 top-1 flex justify-between">{fighter(info.seat, false)}{fighter((1 - info.seat) as 0 | 1, true)}</div>
            <div className="absolute inset-x-0 bottom-1 flex items-end justify-between px-3 text-sm font-bold" aria-live="polite">
              <span className="chip">{state.turn === info.seat ? '✨ Your turn' : `${info.players[state.turn].username}'s turn`}</span>
              <span className="chip !py-0.5 !text-[11px]">{THEMES[info.theme % THEMES.length].name}</span>
              <span className={`chip ${left <= 5 ? '!text-rose-600' : ''}`}>⏱ {left}s</span>
            </div>
          </>
        )}
      </div>
      <div className="rounded-t-[1.75rem] bg-white/60 px-2 pt-1 backdrop-blur-sm">
        <div className="h-5 truncate text-center text-xs font-extrabold text-petal-deep">{callout || state?.log.at(-1)}</div>
        <div className={`mx-auto grid grid-cols-7 gap-1 ${shake ? 'shake' : ''}`} style={{ touchAction: 'none', width: 'min(100%, 47dvh)' }} onPointerMove={drift} onPointerUp={() => (drag.current = null)}>
          {board.map((s, i) => (
            <button key={i} aria-label={`${s} tile ${i + 1}`} data-tile={i} onPointerDown={(e) => { (e.target as Element).releasePointerCapture?.(e.pointerId); down(i, e); }}
              className={`aspect-square rounded-xl bg-gradient-to-br text-[clamp(1rem,min(7vw,3.4dvh),1.9rem)] leading-none ${LOOK[s][1]} ${selected === i ? 'scale-110 ring-4 ring-petal-deep' : ''} ${cleared.includes(i) ? 'vanish' : ''}`}>
              {LOOK[s][0]}
            </button>
          ))}
        </div>
        {me && (
          <div className="grid grid-cols-4 gap-2 py-2" style={{ paddingBottom: 'calc(.5rem + env(safe-area-inset-bottom))' }}>
            {POTIONS.map(([p, icon]) => (
              <button key={p} className="btn-soft !px-1 !py-1.5 text-[11px]" disabled={!mine || me.usedPotion || me.cooldown > 0 || !me.potions[p]} onClick={() => move({ a: 'potion', potion: p, turn })}>
                <div className="text-lg leading-6">{icon}</div>{me.cooldown > 0 ? `wait ${me.cooldown}` : `${p} ×${me.potions[p]}`}
              </button>
            ))}
            <button className="btn !px-1 !py-1.5 text-[11px]" disabled={!mine || me.mana < SPELL.burst.cost} onClick={() => move({ a: 'burst', turn })}><div className="text-lg leading-6">💥</div>Burst {SPELL.burst.cost}MP</button>
          </div>
        )}
      </div>
    </div>
  );
}
