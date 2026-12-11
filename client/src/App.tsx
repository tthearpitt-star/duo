import { Suspense, lazy, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { AVATARS, BRAND, GAMES, KART_COLORS, KART_STYLES, type Difficulty, type GameType } from '../../shared/config';
import { TRACKS } from '../../shared/kart';
import { api, connectLive, disconnectLive, send, subscribe } from './net';
import { sfx } from './audio';
import { Avatar, CharacterPicker, Logo, Modal, ReactionBar, Reactions, SoundControls, type MatchInfo, type Profile } from './ui';
import { Confetti, GameArt } from './art';
import { enterFullscreen, toggleFullscreen } from './fullscreen';
import Kart from './games/Kart';
import Ztype from './games/Ztype';

// The 3D games load only when first played, so the home screen stays light.
const Spell = lazy(() => import('./games/Spell'));
const Spider = lazy(() => import('./games/Spider'));
const SCREENS = { spell: Spell, kart: Kart, spider: Spider, ztype: Ztype };
const TINT: Record<GameType, string> = { spell: 'from-[#f3ecff] to-[#ffdceb]', kart: 'from-[#e1f7ec] to-[#fff3c4]', spider: 'from-[#ffeee0] to-[#ffd7e3]', ztype: 'from-[#dfe9ff] to-[#eadfff]' };
interface Me { me: Profile; partner: Profile | null }
interface Presence { state: string; game?: GameType }
interface Setup { difficulty: Difficulty; track: number; length: string }

const pairFromUrl = new URLSearchParams(location.search).get('pair') ?? '';

function useAction() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return { error, busy, run };
}

function Welcome({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<'home' | 'register' | 'login' | 'reset'>(pairFromUrl ? 'register' : 'home');
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [recovery, setRecovery] = useState('');
  const { error, busy, run } = useAction();
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    void run(async () => {
      const res = await api(`/${mode}`, { ...data, avatar });
      if (res.recovery) setRecovery(res.recovery); else onDone();
    });
  };
  if (recovery)
    return (
      <div className="screen pt-16 text-center">
        <div className="card">
          <h2 className="text-xl font-black">Save your recovery code</h2>
          <p className="mt-2 text-sm text-cocoa-soft">It is the only way to reset a forgotten password. It is shown once.</p>
          <p className="my-4 select-all rounded-2xl border-2 border-dashed border-petal bg-white py-3 font-mono text-xl text-cocoa">{recovery}</p>
          <button className="btn w-full" onClick={onDone}>I saved it</button>
        </div>
      </div>
    );
  return (
    <div className="screen relative flex min-h-dvh flex-col justify-center gap-6 text-center">
      <Confetti />
      <div className="relative flex flex-col items-center gap-2">
        <div className="bob mb-1 flex items-end justify-center">
          <div className="-mr-3 rotate-[-6deg] rounded-full bg-lav p-1.5 shadow-lg"><Avatar who="boy" size={92} /></div>
          <span className="z-10 -mb-1 text-3xl" aria-hidden>💗</span>
          <div className="-ml-3 rotate-[6deg] rounded-full bg-blush p-1.5 shadow-lg"><Avatar who="girl" size={92} /></div>
        </div>
        <Logo big />
        <p className="font-display text-lg font-semibold italic text-cocoa-soft">{BRAND.tagline}</p>
        {pairFromUrl && <p className="chip">💌 Your partner invited you. Sign up or log in to connect.</p>}
      </div>
      {mode === 'home' ? (
        <div className="flex flex-col gap-3">
          <button className="btn" onClick={() => setMode('register')}>Create account</button>
          <button className="btn-soft" onClick={() => setMode('login')}>Log in</button>
          <p className="text-sm text-cocoa-soft">Sign in once, connect with your partner once, then just play.</p>
        </div>
      ) : (
        <form className="card pop-in flex flex-col gap-3 text-left" onSubmit={submit}>
          <h2 className="text-center text-2xl font-black">{mode === 'register' ? 'Let’s get you started' : mode === 'login' ? 'Welcome back' : 'Reset password'}</h2>
          {mode === 'register' && (
            <>
              <input className="field" name="username" placeholder="Your name" maxLength={20} required />
              <CharacterPicker value={avatar} onPick={setAvatar} />
            </>
          )}
          <input className="field" name="email" type="email" placeholder="Email" autoComplete="email" required />
          {mode === 'reset' && <input className="field" name="recovery" placeholder="Recovery code" required />}
          <input className="field" name="password" type="password" minLength={8} placeholder={mode === 'reset' ? 'New password (8+ characters)' : 'Password (8+ characters)'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required />
          {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
          <button className="btn" disabled={busy}>{mode === 'register' ? 'Create account' : mode === 'login' ? 'Log in' : 'Reset password'}</button>
          <div className="flex justify-between text-sm font-bold text-petal-deep">
            <button type="button" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Create account' : 'I have an account'}</button>
            {mode === 'login' && <button type="button" onClick={() => setMode('reset')}>Forgot password?</button>}
          </div>
        </form>
      )}
    </div>
  );
}

function Pairing({ onPaired }: { onPaired: () => void }) {
  const [mine, setMine] = useState('');
  const [theirs, setTheirs] = useState(pairFromUrl);
  const [copied, setCopied] = useState(false);
  const { error, busy, run } = useAction();
  const link = `${location.origin}/?pair=${mine}`;
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Be my DUO', url: link });
      else { await navigator.clipboard.writeText(link); setCopied(true); }
    } catch { /* share sheet closed */ }
  };
  return (
    <div className="card flex flex-col gap-3 text-center">
      <h2 className="text-2xl font-black">Connect with your partner 💞</h2>
      <p className="text-sm text-cocoa-soft">You only do this once.</p>
      {mine ? (
        <>
          <p className="select-all rounded-2xl border-2 border-dashed border-petal bg-white py-3 font-mono text-2xl tracking-widest text-cocoa" data-testid="code">{mine}</p>
          <button className="btn" onClick={share}>{copied ? 'Link copied!' : 'Share invite link'}</button>
          <p className="text-xs text-cocoa-soft">Works once and expires in 24 hours.</p>
        </>
      ) : <button className="btn" disabled={busy} onClick={() => run(async () => setMine((await api('/pair/code', {})).code))}>Get my invite link</button>}
      <div className="text-xs text-cocoa-soft">— or enter theirs —</div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(async () => { await api('/pair/join', { code: theirs }); history.replaceState(null, '', '/'); onPaired(); }); }}>
        <input className="field !min-w-0 text-center font-mono uppercase" value={theirs} onChange={(e) => setTheirs(e.target.value)} placeholder="CODE" aria-label="Partner code" required />
        <button className="btn" disabled={busy}>Connect</button>
      </form>
      {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
    </div>
  );
}

function Settings({ data, onClose, reload, logout }: { data: Me; onClose: () => void; reload: () => void; logout: () => void }) {
  const [name, setName] = useState(data.me.username);
  const [pw, setPw] = useState('');
  const [unpair, setUnpair] = useState(false);
  const { error, run } = useAction();
  const save = (patch: object) => run(async () => { await api('/profile', patch); reload(); });
  return (
    <Modal>
      <div className="flex max-h-[80dvh] flex-col gap-3 overflow-auto text-left">
        <div className="flex items-center justify-between"><h2 className="text-2xl font-black">Settings</h2><button className="chip" onClick={onClose}>Close</button></div>
        <div className="flex gap-2"><input className="field !min-w-0" value={name} maxLength={20} aria-label="Your name" onChange={(e) => setName(e.target.value)} /><button className="btn-soft" onClick={() => save({ username: name })}>Save</button></div>
        <CharacterPicker value={AVATARS.includes(data.me.avatar) ? data.me.avatar : 'boy'} onPick={(a) => save({ avatar: a })} />
        <p className="text-sm font-bold">Kart</p>
        <div className="flex gap-2">{KART_COLORS.map((c) => <button key={c} aria-label={`Kart colour ${c}`} className={`h-9 w-9 rounded-full ${c === data.me.kart_color ? 'ring-4 ring-petal ring-offset-2 ring-offset-cream' : ''}`} style={{ background: c }} onClick={() => save({ kart_color: c })} />)}</div>
        <div className="flex gap-2">{KART_STYLES.map((s) => <button key={s} aria-pressed={s === data.me.kart_style} className="btn-soft flex-1 capitalize" onClick={() => save({ kart_style: s })}>{s}</button>)}</div>
        <p className="text-sm font-bold">Sound</p>
        <SoundControls />
        <button className="btn-soft" onClick={logout}>Log out</button>
        {data.partner && (unpair ? (
          <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void run(async () => { await api('/pair/leave', { password: pw }); onClose(); reload(); }); }}>
            <p className="text-sm">Enter your password to unpair from {data.partner.username}.</p>
            <input className="field" type="password" value={pw} onChange={(e) => setPw(e.target.value)} aria-label="Password" required />
            <button className="btn btn-danger">Unpair</button>
          </form>
        ) : <button className="text-sm text-rose-600 underline" onClick={() => setUnpair(true)}>Unpair…</button>)}
        {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
      </div>
    </Modal>
  );
}

function statusText(partner: Profile | null, p: Presence) {
  if (!partner) return 'No partner yet';
  if (p.state === 'playing') return `${partner.username} is playing ${GAMES[p.game!].name}`;
  if (p.state === 'online') return `${partner.username} is online`;
  if (p.state === 'away') return `${partner.username} is away (app in background)`;
  return `${partner.username} is offline`;
}

function Dashboard({ data, presence, stats, onPick, openSettings, reload }: { data: Me; presence: Presence; stats: any; onPick: (g: GameType, robot?: boolean) => void; openSettings: () => void; reload: () => void }) {
  const { me, partner } = data;
  const dot = { online: 'bg-emerald-400', away: 'bg-amber-400', playing: 'bg-sky-400' }[presence.state] ?? 'bg-slate-300';
  const hour = new Date().getHours();
  const featured = (Object.keys(GAMES) as GameType[])[new Date().getDate() % 4];
  const live = !!partner && (presence.state === 'online' || presence.state === 'away');
  return (
    <div className="screen flex flex-col gap-4">
      <header className="flex items-center justify-between">
        <Logo />
        <div className="flex items-center gap-2">
          <span title={me.username}><Avatar who={me.avatar} size={40} /></span>
          <span className="relative" title={partner?.username ?? 'No partner'}>{partner ? <Avatar who={partner.avatar} size={40} /> : <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-dashed border-petal bg-white text-xl">💞</span>}<span className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white ${dot}`} /></span>
          <button className="chip text-lg" aria-label="Settings" onClick={openSettings}>⚙️</button>
        </div>
      </header>
      <div>
        <h1 className="text-3xl font-black">{hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}, {me.username}!</h1>
        <p className="flex items-center gap-2 text-sm font-semibold text-cocoa-soft" data-testid="presence"><span className={`h-2 w-2 rounded-full ${dot}`} />{statusText(partner, presence)}</p>
      </div>
      {!partner && <Pairing onPaired={reload} />}
      <button className={`relative overflow-hidden rounded-[1.75rem] border-2 border-white bg-gradient-to-br p-5 text-left shadow-[0_10px_30px_rgba(143,118,224,0.2)] ${TINT[featured]}`} onClick={() => onPick(featured)}>
        <span className="chip">✨ Today’s pick</span>
        <div className="mt-2 max-w-[55%] font-display text-2xl font-black leading-tight">{GAMES[featured].name}</div>
        <div className="mt-0.5 max-w-[55%] text-sm font-semibold text-cocoa-soft">{GAMES[featured].blurb}</div>
        <span className="mt-3 inline-block rounded-full bg-petal-deep px-4 py-1.5 text-sm font-extrabold text-white shadow-[0_3px_0_#b13a62]">Play now</span>
        <GameArt game={featured} className="bob absolute right-3 top-6 h-28 w-36 rounded-[1.5rem] border-4 border-white shadow-lg" />
      </button>
      <div className="grid grid-cols-2 gap-3">
        {(Object.keys(GAMES) as GameType[]).map((g) => (
          <div key={g} className="card flex flex-col !p-2.5 transition sm:hover:-translate-y-1">
            <GameArt game={g} className="h-24 w-full rounded-[1.25rem]" />
            <h3 className="mt-2 px-1 text-lg font-black leading-tight">{GAMES[g].name}</h3>
            <p className="flex-1 px-1 text-xs font-semibold text-cocoa-soft">{GAMES[g].blurb}</p>
            <p className="my-1.5 px-1 text-[11px] font-bold text-lav-deep">{live ? '👫 Partner + 🤖 Robot' : '🤖 Robot ready'}</p>
            <button className="btn !px-2 !py-2 text-sm" data-testid={`play-${g}`} onClick={() => onPick(g)}>Play</button>
          </div>
        ))}
      </div>
      <button className="btn-soft" onClick={() => onPick(featured, true)}>🤖 Play with Robot</button>
      {stats && (
        <>
          <section className="card">
            <h2 className="text-xl font-black">Our scoreboard</h2>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              {([[stats.wins, 'Your wins', 'bg-blush'], [stats.partnerWins, 'Their wins', 'bg-lav'], [stats.together, 'Together', 'bg-mint']] as const).map(([n, label, tint]) => (
                <div key={label} className={`rounded-2xl py-2 ${tint}`}><div className="font-display text-3xl font-black">{n}</div><div className="text-xs font-bold text-cocoa-soft">{label}</div></div>
              ))}
            </div>
            <p className="mt-2 text-center text-xs font-semibold text-cocoa-soft">{stats.total} games played{stats.favourite ? ` · Favourite: ${GAMES[stats.favourite as GameType].name}` : ''}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">{stats.achievements.map((a: any) => <span key={a.name} className={`chip ${a.done ? '!border-[#ffd24a] !bg-butter' : 'opacity-60'}`} title={a.hint}>🏆 {a.name}</span>)}</div>
          </section>
          <section className="card">
            <h2 className="text-xl font-black">Recent matches</h2>
            {stats.recent.length === 0 && <p className="text-sm text-cocoa-soft">Nothing yet. Pick a game!</p>}
            {stats.recent.map((r: any) => (
              <div key={r.at} className="mt-2 flex items-center justify-between rounded-2xl bg-white/70 px-3 py-2 text-sm font-semibold">
                <span>{GAMES[r.game as GameType].icon} {GAMES[r.game as GameType].name}{r.robot ? ' 🤖' : ''}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${r.outcome === 'win' ? 'bg-mint text-emerald-700' : r.outcome === 'loss' ? 'bg-blush text-rose-700' : 'bg-lav text-cocoa'}`}>{r.outcome}</span>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}

function GameSetup({ game, partner, presence, forceRobot, onStart, onClose }: { game: GameType; partner: Profile | null; presence: Presence; forceRobot: boolean; onStart: (robot: boolean, s: Setup) => void; onClose: () => void }) {
  const [s, set] = useState<Setup>({ difficulty: 'medium', track: 0, length: 'short' });
  const canInvite = !!partner && (presence.state === 'online' || presence.state === 'away');
  const choice = <T,>(options: [T, string][], value: T, pick: (v: T) => void) => (
    <div className="flex gap-2">{options.map(([v, label]) => <button key={label} aria-pressed={v === value} className="btn-soft flex-1 !px-1 !py-2 text-sm" onClick={() => pick(v)}>{label}</button>)}</div>
  );
  return (
    <Modal>
      <div className="flex flex-col gap-3">
        <GameArt game={game} className="h-28 w-full rounded-3xl border-4 border-white shadow-md" />
        <h2 className="text-2xl font-black">{GAMES[game].name}</h2>
        {game === 'kart' && (
          <>
            {choice(TRACKS.map((t, i) => [i, t.name] as [number, string]), s.track, (track) => set({ ...s, track }))}
            {choice([['short', '1 lap'], ['medium', '3 laps'], ['long', '5 laps']], s.length, (length) => set({ ...s, length }))}
          </>
        )}
        {canInvite && !forceRobot && <button className="btn" data-testid="invite" onClick={() => onStart(false, s)}>💌 Invite {partner!.username}</button>}
        {!canInvite && !forceRobot && <p className="text-sm font-semibold text-cocoa-soft">{statusText(partner, presence)}</p>}
        <p className="text-xs font-extrabold uppercase tracking-wide text-cocoa-soft">Robot difficulty</p>
        {choice<Difficulty>([['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], s.difficulty, (difficulty) => set({ ...s, difficulty }))}
        <button className="btn-soft" data-testid="robot" onClick={() => onStart(true, s)}>🤖 Play with Robot</button>
        <button className="text-sm font-bold text-cocoa-soft" onClick={onClose}>Cancel</button>
      </div>
    </Modal>
  );
}

function Result({ info, over, onRematch, onHome }: { info: MatchInfo; over: any; onRematch: () => void; onHome: () => void }) {
  const won = over.winner === info.seat;
  const mine = info.seat, other = 1 - info.seat;
  const secs = (v: number | null) => (v === null ? 'DNF' : `${(v / 1000).toFixed(2)}s`);
  const rows: [string, string, string][] = [];
  const d = over.detail;
  if (info.game === 'spell') rows.push(['Damage dealt', d.damage[mine], d.damage[other]], ['Healing', d.healed[mine], d.healed[other]]);
  if (info.game === 'kart') {
    rows.push(['Finish time', secs(d.times[mine]), secs(d.times[other])]);
    const laps = Math.max(d.laps[0].length, d.laps[1].length);
    for (let i = 0; i < laps; i++) rows.push([`Lap ${i + 1}`, secs(d.laps[mine][i] ?? null), secs(d.laps[other][i] ?? null)]);
  }
  if (info.game === 'spider') rows.push(['Rounds won', String(over.scores[mine]), String(over.scores[other])]);
  if (info.game === 'ztype') rows.push(['Score', over.scores[mine], over.scores[other]], ['Accuracy', `${d.accuracy[mine]}%`, `${d.accuracy[other]}%`], ['Best combo', d.combo[mine], d.combo[other]], ['Kills', d.kills[mine], d.kills[other]]);
  return (
    <Modal>
      <div className="float text-7xl">{over.winner === null ? '🤝' : won ? '🏆' : '🥲'}</div>
      <h2 className="font-display text-4xl font-black" data-testid="result">{over.winner === null ? 'It’s a draw!' : won ? 'Victory!' : 'Defeat'}</h2>
      <table className="my-3 w-full text-sm">
        <thead><tr className="text-cocoa-soft"><th /><th>You</th><th>{info.players[other].username}</th></tr></thead>
        <tbody>{rows.map(([label, a, b]) => <tr key={label}><td className="text-left">{label}</td><td>{a}</td><td>{b}</td></tr>)}</tbody>
      </table>
      <div className="flex gap-2"><button className="btn flex-1" onClick={onRematch}>Rematch</button><button className="btn-soft flex-1" onClick={onHome}>Home</button></div>
    </Modal>
  );
}

export default function App() {
  const [data, setData] = useState<Me | null | undefined>(undefined);
  const [presence, setPresence] = useState<Presence>({ state: 'offline' });
  const [stats, setStats] = useState<any>(null);
  const [match, setMatch] = useState<MatchInfo | null>(null);
  const [over, setOver] = useState<any>(null);
  const [paused, setPaused] = useState(false);
  const [connected, setConnected] = useState(true);
  const [invite, setInvite] = useState<any>(null);
  const [sent, setSent] = useState<any>(null);
  const [picking, setPicking] = useState<{ game: GameType; robot: boolean } | null>(null);
  const [settings, setSettings] = useState(false);
  const [toast, setToast] = useState('');
  const lastSetup = useRef<Setup>({ difficulty: 'medium', track: 0, length: 'short' });
  const toastTimer = useRef(0);
  const overRef = useRef<unknown>(null);
  overRef.current = over;
  const [shown, setShown] = useState(false);
  // Let the knockout animation play before the result card covers it.
  useEffect(() => {
    if (!over) return setShown(false);
    const wait = window.setTimeout(() => setShown(true), match?.game === 'spell' ? 3200 : 300);
    return () => clearTimeout(wait);
  }, [over, match?.game]);

  const say = useCallback((text: string) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 3500);
  }, []);
  const load = useCallback(async () => {
    try {
      setData(await api<Me>('/me'));
      setStats(await api('/stats'));
    } catch (e) {
      if ((e as any).status === 401) { disconnectLive(); setData(null); }
      else { say('Cannot reach the server. Retrying…'); setTimeout(load, 3000); }
    }
  }, [say]);
  useEffect(() => { void load(); }, [load]);

  const signedIn = !!data;
  useEffect(() => {
    if (!signedIn) return;
    const unsub = subscribe((m) => {
      if (m.t === 'online') setConnected(true);
      if (m.t === 'offline') setConnected(false);
      if (m.t === 'presence') setPresence(m.partner);
      if (m.t === 'toast') say(m.text);
      if (m.t === 'refresh') void load();
      if (m.t === 'invite') { setInvite(m); sfx('tick'); navigator.vibrate?.(150); }
      if (m.t === 'invite-sent') setSent(m);
      if (m.t === 'invite-closed') {
        setInvite((x: any) => (x?.id === m.id ? null : x));
        setSent((x: any) => {
          if (x?.id !== m.id) return x;
          if (m.result === 'declined') say('They said not now 🥺');
          if (m.result === 'expired') say('Invitation expired');
          return null;
        });
      }
      if (m.t === 'match') { setMatch(m); setOver(null); setPaused(false); setPicking(null); setSettings(false); }
      // A reconnect with no game running means the old one is gone (for example after a server restart).
      // A finished match stays on screen so its result can still be read.
      if (m.t === 'idle') { setPaused(false); if (!overRef.current) setMatch(null); }
      if (m.t === 'paused') setPaused(true);
      if (m.t === 'resumed') setPaused(false);
      if (m.t === 'over') { setOver(m); setPaused(false); void load(); }
      if (m.t === 'abandoned') { setMatch(null); say(m.reason); }
      if (m.t === 'left') setMatch(null);
    });
    connectLive();
    return unsub;
  }, [signedIn, load, say]);

  if (data === undefined) return <div className="flex min-h-dvh flex-col items-center justify-center gap-4"><div className="float"><Logo big /></div><p className="animate-pulse text-sm font-bold text-cocoa-soft">Loading…</p></div>;
  if (data === null) return <Welcome onDone={() => void load()} />;

  const start = (game: GameType, robot: boolean, setup: Setup) => {
    enterFullscreen();
    lastSetup.current = setup;
    setPicking(null);
    send({ t: robot ? 'robot' : 'invite', game, ...setup });
  };
  const home = () => { setMatch(null); setOver(null); };
  const Screen = match ? SCREENS[match.game] : null;

  return (
    <>
      {match && Screen ? (
        <div className="game">
          <div className="flex items-center justify-between gap-2 px-2 py-1.5">
            <button className="chip" onClick={() => { if (over) return home(); send({ t: 'leave' }); setMatch(null); }}>← Quit</button>
            <b className="truncate font-display text-lg">{GAMES[match.game].name}</b>
            <div className="flex items-center gap-1">
              <button className="chip text-base" aria-label="Full screen" onClick={toggleFullscreen}>⛶</button>
              {match.robot ? <span className="chip">🤖 {match.difficulty}</span> : <ReactionBar />}
            </div>
          </div>
          <Suspense fallback={<p className="m-auto animate-pulse font-bold text-cocoa-soft">Loading arena…</p>}>
            <div className={`flex min-h-0 flex-1 flex-col ${match.game === 'spell' || match.game === 'spider' ? '' : 'px-2 pb-2'}`}><Screen key={match.id} info={match} /></div>
          </Suspense>
        </div>
      ) : (
        <Dashboard data={data} presence={presence} stats={stats} reload={() => void load()} openSettings={() => setSettings(true)} onPick={(game, robot) => setPicking({ game, robot: !!robot })} />
      )}
      {picking && !match && <GameSetup game={picking.game} forceRobot={picking.robot} partner={data.partner} presence={presence} onClose={() => setPicking(null)} onStart={(robot, s) => start(picking.game, robot, s)} />}
      {settings && <Settings data={data} onClose={() => setSettings(false)} reload={() => void load()} logout={() => { void api('/logout', {}).then(() => { disconnectLive(); setSettings(false); setData(null); }); }} />}
      {match && over && shown && <Result info={match} over={over} onHome={home} onRematch={() => start(match.game, match.robot, lastSetup.current)} />}
      {match && paused && !over && <Modal><h2 className="text-2xl font-black">Game paused ⏸️</h2><p className="my-2 text-sm">Waiting up to a minute for your partner to reconnect.</p><button className="btn-soft" onClick={() => { send({ t: 'leave' }); setMatch(null); }}>Leave game</button></Modal>}
      {sent && <Modal><GameArt game={sent.game as GameType} className="float mx-auto mb-3 h-24 w-40 rounded-3xl border-4 border-white shadow-md" /><h2 className="text-2xl font-black">Waiting for {data.partner?.username}…</h2><button className="btn-soft mt-3" onClick={() => { send({ t: 'cancel', id: sent.id }); setSent(null); }}>Cancel invitation</button></Modal>}
      {invite && (
        <Modal>
          <GameArt game={invite.game as GameType} className="float mx-auto mb-3 h-24 w-40 rounded-3xl border-4 border-white shadow-md" />
          <div className="mb-2 flex justify-center"><Avatar who={invite.from.avatar} size={72} /></div>
          <h2 className="text-2xl font-black">{invite.from.username} wants to play {GAMES[invite.game as GameType].name}!</h2>
          <div className="mt-4 flex gap-2">
            <button className="btn flex-1" data-testid="accept" onClick={() => { enterFullscreen(); send({ t: 'answer', id: invite.id, accept: true }); setInvite(null); }}>Accept</button>
            <button className="btn-soft flex-1" onClick={() => { send({ t: 'answer', id: invite.id, accept: false }); setInvite(null); }}>Decline</button>
          </div>
        </Modal>
      )}
      {!connected && <div className="fixed inset-x-0 top-0 z-50 bg-amber-300 py-1 text-center text-sm font-extrabold text-cocoa">Reconnecting…</div>}
      {toast && <div role="status" className="pop-in fixed inset-x-4 bottom-6 z-50 mx-auto max-w-sm rounded-full border-2 border-blush bg-white px-5 py-3 text-center font-bold text-cocoa shadow-2xl">{toast}</div>}
      <Reactions />
    </>
  );
}
