import { useEffect, useRef, useState } from 'react';
import type { Difficulty } from '../../../shared/config';
import { SPIDER, meter } from '../../../shared/spider';
import { move, subscribe } from '../net';
import { music, sfx } from '../audio';
import { SoundControls, type MatchInfo } from '../ui';

interface View { phase: 'countdown' | 'playing' | 'result'; round: number; level: Difficulty; holder: 0 | 1; scores: [number, number]; passes: number; since: number; stunned: number; fake: boolean; loser: 0 | 1 | null }

function SpiderArt() {
  return (
    <svg viewBox="-60 -50 120 100" className="h-24 w-28 drop-shadow-lg">
      {[-1, 1].map((s) => [-24, -8, 8, 24].map((y) => <path key={`${s}${y}`} d={`M${s * 14} ${y / 3} Q${s * 40} ${y - 18} ${s * 54} ${y + 8}`} stroke="#1b1030" strokeWidth="5" fill="none" strokeLinecap="round" />))}
      <circle r="27" fill="#3a2463" />
      {[-10, 10].map((x) => <g key={x}><circle cx={x} cy="-5" r="9" fill="#fff" /><circle cx={x} cy="-4" r="4.5" fill="#111" /></g>)}
      <path d="M-8 11 Q0 18 8 11" stroke="#ff8fb3" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export default function Spider({ info }: { info: MatchInfo }) {
  const [view, setView] = useState<View | null>(null);
  const [fumble, setFumble] = useState(false);
  const caught = useRef({ key: '', at: 0 });
  const needle = useRef<HTMLDivElement>(null);
  const latest = useRef<View | null>(null);

  useEffect(() => subscribe((m, at) => {
    if (m.t !== 'spider') return;
    const key = `${m.round}:${m.passes}:${m.phase}`;
    const previous = latest.current;
    if (caught.current.key !== key) caught.current = { key, at: at - m.since };
    if (previous && previous.phase === 'playing' && m.phase === 'playing' && previous.passes === m.passes && !m.fake && !previous.fake && m.stunned > 0 && m.holder === info.seat) {
      sfx('bad'); setFumble(true); setTimeout(() => setFumble(false), 700);
    }
    if (previous?.passes !== m.passes && m.phase === 'playing') sfx('hit');
    if (m.phase === 'result' && previous?.phase !== 'result') sfx(m.loser === info.seat ? 'lose' : 'win');
    latest.current = m;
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

  if (!view) return <p className="m-auto">Waking the spider…</p>;
  const cfg = SPIDER[view.level];
  const person = (seat: 0 | 1) => (
    <div className={`flex flex-col items-center gap-1 rounded-3xl p-3 transition ${view.holder === seat ? 'bg-rose-500/40 ring-4 ring-rose-300' : 'bg-white/10'}`}>
      <span className="text-5xl">{info.players[seat].avatar}</span>
      <span className="text-sm font-bold">{seat === info.seat ? 'You' : info.players[seat].username} · {view.scores[seat]}</span>
    </div>
  );

  return (
    <div className={`flex min-h-0 flex-1 flex-col gap-3 ${fumble ? 'shake' : ''}`}>
      <div className="flex justify-between text-sm font-bold"><span>Round {view.round + 1}/3</span><span className="chip uppercase">{view.level}</span></div>
      <div className="flex h-8 items-end justify-center gap-1" aria-label={playing ? 'Music is playing' : 'Music stopped'}>
        {Array.from({ length: 14 }, (_, i) => <span key={i} className={`h-8 w-2 rounded-full ${playing ? 'bar bg-yellow-300' : 'bg-white/20'}`} style={{ animationDelay: `${(i % 5) * 0.1}s`, animationDuration: `${60 / cfg.bpm}s`, transform: playing ? undefined : 'scaleY(.15)' }} />)}
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-between rounded-3xl bg-black/25 py-3">
        {person((1 - info.seat) as 0 | 1)}
        <div className="absolute left-1/2 transition-all duration-300 ease-out" style={{ top: view.holder === info.seat ? '66%' : '34%', transform: `translate(-50%,-50%) rotate(${view.passes * 360}deg)` }}><SpiderArt /></div>
        <div className="z-10 text-center text-2xl font-black" aria-live="assertive">
          {view.phase === 'countdown' && <span>Get ready…</span>}
          {view.fake && <span className="text-yellow-300">…or not? 👀</span>}
          {view.phase === 'result' && <span className="rounded-2xl bg-rose-600 px-4 py-2">{view.loser === info.seat ? '🛑 STOP! You got the spider' : '🛑 STOP! You’re safe'}</span>}
        </div>
        {person(info.seat)}
      </div>
      <div className="relative h-8 overflow-hidden rounded-full bg-black/40" aria-hidden>
        <div className="absolute inset-y-0 bg-emerald-400/80" style={{ left: `${(0.5 - cfg.zone / 2) * 100}%`, width: `${cfg.zone * 100}%` }} />
        <div ref={needle} className="absolute inset-y-0 w-1.5 -translate-x-1/2 bg-white" />
      </div>
      <button className="btn h-24 text-2xl" disabled={!mine} onPointerDown={toss}>{fumble ? 'Fumbled!' : mine ? 'YEET IT! 🕷️' : 'Wait for it…'}</button>
      <p className="text-center text-xs opacity-70">Tap while the white marker is in the green. Miss and you fumble.</p>
      <SoundControls />
    </div>
  );
}
