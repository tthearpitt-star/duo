import { useEffect, useRef, useState } from 'react';
import type { Difficulty } from '../../../shared/config';
import { SPIDER, meter } from '../../../shared/spider';
import { move, subscribe } from '../net';
import { music, sfx } from '../audio';
import { SoundControls, type MatchInfo } from '../ui';
import { createYard } from '../three/yard';
import { THEMES } from '../three/themes';

interface View { phase: 'countdown' | 'playing' | 'result'; round: number; level: Difficulty; holder: 0 | 1; scores: [number, number]; passes: number; since: number; stunned: number; fake: boolean; loser: 0 | 1 | null }

export default function Spider({ info }: { info: MatchInfo }) {
  const [view, setView] = useState<View | null>(null);
  const [fumble, setFumble] = useState(false);
  const caught = useRef({ key: '', at: 0 });
  const needle = useRef<HTMLDivElement>(null);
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
    const key = `${m.round}:${m.passes}:${m.phase}`;
    const previous = latest.current;
    if (caught.current.key !== key) caught.current = { key, at: at - m.since };
    if (previous && previous.phase === 'playing' && m.phase === 'playing' && previous.passes === m.passes && !m.fake && !previous.fake && m.stunned > 0 && m.holder === info.seat) {
      sfx('bad'); yard.current?.fumble(info.seat); setFumble(true); setTimeout(() => setFumble(false), 700);
    }
    if (previous?.passes !== m.passes && m.phase === 'playing') sfx('hit');
    if (m.phase === 'result' && previous?.phase !== 'result') sfx(m.loser === info.seat ? 'lose' : 'win');
    latest.current = m;
    yard.current?.update(m, SPIDER[m.level as Difficulty].bpm);
    setView(m);
  }), [info.seat]);

  const playing = view?.phase === 'playing' && !view.fake;
  useEffect(() => (playing ? music(SPIDER[view!.level].bpm) : undefined), [playing, view?.level]);

  useEffect(() => {
    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const v = latest.current;
      if (needle.current && v) needle.current.style.left = `${meter(performance.now() - caught.current.at, SPIDER[v.level].period) * 100}%`;
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, []);

  const mine = view?.phase === 'playing' && view.holder === info.seat;
  const toss = () => { if (mine) move({ a: 'throw', pass: view!.passes, at: performance.now() - caught.current.at }); };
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
    <div className={`relative min-h-0 flex-1 ${fumble ? 'shake' : ''}`}>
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
        <div className="relative h-8 overflow-hidden rounded-full border-2 border-white/40 bg-black/60" aria-hidden>
          <div className="absolute inset-y-0 bg-emerald-400/90" style={{ left: `${(0.5 - cfg.zone / 2) * 100}%`, width: `${cfg.zone * 100}%` }} />
          <div ref={needle} className="absolute inset-y-0 w-1.5 -translate-x-1/2 bg-white" />
        </div>
        <button className="btn pointer-events-auto mt-2 h-20 text-2xl" disabled={!mine} onPointerDown={toss}>{fumble ? 'Fumbled!' : mine ? 'YEET IT! 🕷️' : 'Wait for it…'}</button>
        <div className="pointer-events-auto mt-1 flex items-center justify-between gap-2 text-[11px]">
          {soundOpen ? <div className="flex-1"><SoundControls /></div> : <span className="opacity-90 drop-shadow-[0_1px_2px_#000]">Tap while the marker is in the green.</span>}
          <button className="chip !bg-black/55" aria-label="Sound settings" onClick={() => setSoundOpen(!soundOpen)}>🔊</button>
        </div>
      </div>
    </div>
  );
}
