import { useEffect, useRef, useState } from 'react';
import type { Difficulty } from '../../../shared/config';
import { SPIDER } from '../../../shared/spider';
import { move, subscribe } from '../net';
import { music, sfx } from '../audio';
import { SoundControls, type MatchInfo } from '../ui';
import { createYard } from '../three/yard';
import { THEMES } from '../three/themes';

interface View { phase: 'countdown' | 'playing' | 'result'; round: number; level: Difficulty; holder: 0 | 1; scores: [number, number]; passes: number; clock: number; crashes: number; crashed: number; stunned: number; fake: boolean; loser: 0 | 1 | null }

export default function Spider({ info }: { info: MatchInfo }) {
  const [view, setView] = useState<View | null>(null);
  const [stuck, setStuck] = useState(0);
  const roundStart = useRef(0);
  const stuckUntil = useRef(0);
  const latest = useRef<View | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const yard = useRef<ReturnType<typeof createYard> | null>(null);
  const [soundOpen, setSoundOpen] = useState(false);

  useEffect(() => {
    try { yard.current = createYard(host.current!, info.theme, [info.players[0].avatar, info.players[1].avatar], info.seat); }
    catch { yard.current = null; /* no WebGL: meter and text still run the game */ }
    return () => { yard.current?.destroy(); yard.current = null; };
  }, [info]);

  useEffect(() => subscribe((m, at) => {
    if (m.t !== 'spider') return;
    const previous = latest.current;
    if (m.phase === 'playing') roundStart.current = at - m.clock;
    if (m.crashes > (previous?.crashes ?? m.crashes)) {
      sfx('bad');
      if (m.holder === info.seat) stuckUntil.current = at + m.stunned;
    }
    if (m.phase !== 'playing') stuckUntil.current = 0;
    if (previous?.passes !== m.passes && m.phase === 'playing') sfx('hit');
    if (m.phase === 'result' && previous?.phase !== 'result') sfx(m.loser === info.seat ? 'lose' : 'win');
    latest.current = m;
    yard.current?.update(m, at);
    setView(m);
  }), [info.seat]);

  const playing = view?.phase === 'playing' && !view.fake;
  useEffect(() => (playing ? music(SPIDER[view!.level].bpm) : undefined), [playing, view?.level]);

  // Countdown shown on the button after a crash.
  useEffect(() => {
    const id = setInterval(() => setStuck(Math.max(0, Math.ceil((stuckUntil.current - performance.now()) / 100) / 10)), 100);
    return () => clearInterval(id);
  }, []);

  const mine = view?.phase === 'playing' && view.holder === info.seat;
  const toss = () => { if (mine && performance.now() >= stuckUntil.current) move({ a: 'throw', pass: view!.passes, at: performance.now() - roundStart.current }); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.code === 'Space' && !e.repeat) { e.preventDefault(); toss(); } };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  const cfg = SPIDER[view?.level ?? 'easy'];
  const tag = (seat: 0 | 1) => (
    <span className={`chip !px-3 !py-1.5 !text-sm ${view?.holder === seat ? '!bg-rose-600' : '!bg-black/55'}`}>
      {view?.holder === seat ? '🕷️ ' : ''}{seat === info.seat ? 'You' : info.players[seat].username} · {view?.scores[seat] ?? 0}
    </span>
  );

  return (
    <div className={`relative min-h-0 flex-1 ${stuck > 0 ? 'shake' : ''}`}>
      <div ref={host} className="absolute inset-0" />
      <div className="pointer-events-none absolute inset-0 flex flex-col px-3" style={{ paddingBottom: 'calc(.75rem + env(safe-area-inset-bottom))' }}>
        <div className="flex items-center justify-between pt-1 text-sm font-bold">
          <span className="chip !bg-black/55">Round {(view?.round ?? 0) + 1}/3</span>
          <span className="text-xs drop-shadow-[0_1px_2px_#000]">{THEMES[(info.theme + (view?.round ?? 0)) % THEMES.length].name}</span>
          <span className="chip !bg-black/55 uppercase">{view?.level ?? 'easy'}</span>
        </div>
        <div className="mt-2 flex h-8 items-end justify-center gap-1" aria-label={playing ? 'Music is playing' : 'Music stopped'}>
          {Array.from({ length: 14 }, (_, i) => <span key={i} className={`h-8 w-2 rounded-full ${playing ? 'bar bg-yellow-300' : 'bg-white/30'}`} style={{ animationDelay: `${(i % 5) * 0.1}s`, animationDuration: `${60 / cfg.bpm}s`, transform: playing ? undefined : 'scaleY(.15)' }} />)}
        </div>
        <div className="mt-1 flex justify-end">{tag((1 - info.seat) as 0 | 1)}</div>
        <div className="flex-1" />
        <div className="mb-3 text-center text-2xl font-black drop-shadow-[0_2px_3px_#000]" aria-live="assertive">
          {view?.phase === 'countdown' && <span>Get ready…</span>}
          {view?.fake && <span className="text-yellow-300">…or not? 👀</span>}
          {view?.phase === 'result' && <span className="rounded-2xl bg-rose-600 px-4 py-2">{view.loser === info.seat ? '🛑 STOP! You got the spider' : '🛑 STOP! You’re safe'}</span>}
        </div>
        <div className="mb-2 flex">{tag(info.seat)}</div>
        <button className="btn pointer-events-auto h-20 text-2xl" disabled={!mine || stuck > 0} onPointerDown={toss}>{stuck > 0 ? `💫 Stuck ${stuck.toFixed(1)}s` : mine ? 'YEET IT! 🕷️' : 'Wait for it…'}</button>
        <div className="pointer-events-auto mt-1 flex items-center justify-between gap-2 text-[11px]">
          {soundOpen ? <div className="flex-1"><SoundControls /></div> : <span className="opacity-90 drop-shadow-[0_1px_2px_#000]">Throw when the road is clear!</span>}
          <button className="chip !bg-black/55" aria-label="Sound settings" onClick={() => setSoundOpen(!soundOpen)}>🔊</button>
        </div>
      </div>
    </div>
  );
}
