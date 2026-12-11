import { useEffect, useState, type ReactNode } from 'react';
import { REACTIONS, type GameType } from '../../shared/config';
import { send, subscribe } from './net';
import { setSound, sound } from './audio';

export interface Profile { id: string | null; username: string; avatar: string; kart_color: string; kart_style: string }
export interface MatchInfo { id: string; game: GameType; seat: 0 | 1; players: Profile[]; robot: boolean; difficulty: string; theme: number }

/** Face of one of the two characters, for menus and lists. */
export function Avatar({ who, size = 40 }: { who: string; size?: number }) {
  if (who === '🤖') return <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-lav" style={{ width: size, height: size, fontSize: size * 0.6 }}>🤖</span>;
  const girl = who === 'girl';
  const hair = '#1d1216', skin = '#f8d2bf';
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className="shrink-0 rounded-full border-2 border-white bg-white shadow-sm" role="img" aria-label={girl ? 'Girl' : 'Boy'}>
      <rect width="100" height="100" fill={girl ? '#ffd1e0' : '#c9e4ff'} />
      {girl && <path d="M20 46 Q10 92 28 104 L72 104 Q90 92 80 46 Z" fill={hair} />}
      <path d="M6 104 Q10 74 50 72 Q90 74 94 104 Z" fill="#b01223" />
      <ellipse cx="50" cy="76" rx="23" ry="8" fill="#86101c" />
      <path d="M42 80 L41 98 M58 80 L59 98" stroke="#f2e8e8" strokeWidth="1.8" strokeLinecap="round" />
      {girl && <><path d="M24 46 Q15 80 25 98 L35 98 Q29 72 33 50 Z" fill={hair} /><path d="M76 46 Q85 80 75 98 L65 98 Q71 72 67 50 Z" fill={hair} /></>}
      <rect x="43" y="62" width="14" height="14" rx="5" fill={skin} />
      <circle cx="25" cy="52" r="4.5" fill={skin} /><circle cx="75" cy="52" r="4.5" fill={skin} />
      <ellipse cx="50" cy="47" rx="25" ry="26" fill={skin} />
      <ellipse cx="34" cy="58" rx="5" ry="3" fill="#ff7f96" opacity=".5" /><ellipse cx="66" cy="58" rx="5" ry="3" fill="#ff7f96" opacity=".5" />
      <ellipse cx="40" cy="50" rx="4" ry="5.2" fill="#24120f" /><ellipse cx="60" cy="50" rx="4" ry="5.2" fill="#24120f" />
      <circle cx="41.6" cy="48" r="1.4" fill="#fff" /><circle cx="61.6" cy="48" r="1.4" fill="#fff" />
      <path d="M34 42 Q40 39.5 46 42 M54 42 Q60 39.5 66 42" stroke={hair} strokeWidth={girl ? 1.4 : 2.2} strokeLinecap="round" fill="none" />
      <path d="M45 62 Q50 66 55 62" stroke="#d9707a" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <circle cx="53" cy="60" r="1.1" fill="#3a2019" />
      {[[30, 32, 11], [42, 24, 13], [57, 24, 13], [69, 32, 11], [50, 30, 13], [27, 44, 6], [73, 44, 6]].map(([x, y, r]) => <circle key={`${x}${y}`} cx={x} cy={y} r={r} fill={hair} />)}
      {[[37, 40, 7], [49, 38, 7], [61, 40, 7]].map(([x, y, r]) => <ellipse key={`${x}${y}`} cx={x} cy={y} rx={r} ry={r * 0.9} fill={hair} />)}
    </svg>
  );
}

export function CharacterPicker({ value, onPick }: { value: string; onPick: (v: string) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {['boy', 'girl'].map((c) => (
        <button type="button" key={c} aria-pressed={value === c} className={`flex flex-col items-center gap-1 rounded-3xl border-2 py-2 text-sm font-extrabold transition ${value === c ? 'border-petal bg-blush shadow-[0_3px_0_#f27ca3]' : 'border-white bg-white/70'}`} onClick={() => onPick(c)}>
          <Avatar who={c} size={64} />{c === 'boy' ? 'Boy' : 'Girl'}
        </button>
      ))}
    </div>
  );
}

export const Logo = ({ big }: { big?: boolean }) => (
  <div className={`flex items-center font-display font-black lowercase tracking-tight text-cocoa ${big ? 'text-7xl' : 'text-3xl'}`} style={{ fontVariationSettings: "'SOFT' 100" }}>
    <span className="relative mr-1.5 inline-block h-[0.9em] w-[1.35em]" aria-hidden>
      <span className="absolute left-0 top-[.05em] h-[.8em] w-[.8em] rounded-full bg-petal" />
      <span className="absolute right-0 top-[.05em] h-[.8em] w-[.8em] rounded-full bg-lav-deep/80 mix-blend-multiply" />
    </span>
    duo
  </div>
);

export function Modal({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center overflow-auto bg-cocoa/40 p-3 backdrop-blur-sm sm:items-center">
      <div className="pop-in w-full max-w-sm rounded-[2rem] border-4 border-white bg-cream p-5 text-center text-cocoa shadow-[0_20px_60px_rgba(75,51,64,0.35)]">{children}</div>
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
      <input aria-label="Volume" className="min-w-0 flex-1 accent-[#f27ca3]" type="range" min="0" max="1" step="0.05" value={s.volume} onChange={(e) => update({ ...s, volume: Number(e.target.value) })} />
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
      {items.map((i) => <div key={i.id} className="rise rounded-full border-2 border-blush bg-white px-4 py-2 text-lg font-bold text-cocoa shadow-xl">{i.r}</div>)}
    </div>
  );
}

export function ReactionBar() {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button className="chip text-base" aria-label="Send a reaction" onPointerDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}>💬</button>
      {open && (
        <div className="pop-in absolute right-0 top-9 z-30 flex w-64 flex-wrap gap-1 rounded-3xl border-2 border-white bg-cream p-2 shadow-2xl">
          {REACTIONS.map((r) => <button key={r} className="chip" onPointerDown={(e) => e.preventDefault()} onClick={() => { send({ t: 'react', r }); setOpen(false); }}>{r}</button>)}
        </div>
      )}
    </div>
  );
}
