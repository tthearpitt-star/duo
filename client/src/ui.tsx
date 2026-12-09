import { useEffect, useState, type ReactNode } from 'react';
import { REACTIONS, type GameType } from '../../shared/config';
import { send, subscribe } from './net';
import { setSound, sound } from './audio';

export interface Profile { id: string | null; username: string; avatar: string; kart_color: string; kart_style: string }
export interface MatchInfo { id: string; game: GameType; seat: 0 | 1; players: Profile[]; robot: boolean; difficulty: string; theme: number }

export const Logo = ({ big }: { big?: boolean }) => (
  <div className={`flex items-center font-black tracking-tight ${big ? 'text-6xl' : 'text-2xl'}`}>
    <span className="relative mr-2 inline-block h-[1em] w-[1.4em]">
      <span className="absolute left-0 top-[.1em] h-[.8em] w-[.8em] rounded-full bg-pink-400" />
      <span className="absolute right-0 top-[.1em] h-[.8em] w-[.8em] rounded-full bg-sky-400/85" />
    </span>
    DUO
  </div>
);

export function Modal({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center overflow-auto bg-black/60 p-3 sm:items-center">
      <div className="pop-in w-full max-w-sm rounded-3xl border border-white/15 bg-[#2b1e5c] p-5 text-center shadow-2xl">{children}</div>
    </div>
  );
}

export function SoundControls() {
  const [s, set] = useState(sound);
  const update = (next: typeof s) => { setSound(next); set(next); };
  return (
    <div className="flex items-center gap-2 text-sm">
      <button className="btn-soft" aria-pressed={s.music} onClick={() => update({ ...s, music: !s.music })}>🎵 {s.music ? 'On' : 'Off'}</button>
      <button className="btn-soft" aria-pressed={s.sfx} onClick={() => update({ ...s, sfx: !s.sfx })}>🔔 {s.sfx ? 'On' : 'Off'}</button>
      <input aria-label="Volume" className="min-w-0 flex-1 accent-pink-400" type="range" min="0" max="1" step="0.05" value={s.volume} onChange={(e) => update({ ...s, volume: Number(e.target.value) })} />
    </div>
  );
}

/** Floating bubbles for the partner's reactions. */
export function Reactions() {
  const [items, set] = useState<{ id: number; r: string }[]>([]);
  useEffect(() => subscribe((m) => {
    if (m.t !== 'react') return;
    const id = performance.now();
    set((x) => [...x.slice(-4), { id, r: m.r }]);
    setTimeout(() => set((x) => x.filter((i) => i.id !== id)), 2500);
  }), []);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-32 z-50 flex flex-col items-center gap-2">
      {items.map((i) => <div key={i.id} className="rise rounded-full bg-white px-4 py-2 text-lg font-bold text-slate-900 shadow-xl">{i.r}</div>)}
    </div>
  );
}

export function ReactionBar() {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button className="chip text-base" aria-label="Send a reaction" onPointerDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}>💬</button>
      {open && (
        <div className="pop-in absolute right-0 top-9 z-30 flex w-64 flex-wrap gap-1 rounded-2xl bg-[#2b1e5c] p-2 shadow-2xl">
          {REACTIONS.map((r) => <button key={r} className="chip" onPointerDown={(e) => e.preventDefault()} onClick={() => { send({ t: 'react', r }); setOpen(false); }}>{r}</button>)}
        </div>
      )}
    </div>
  );
}
