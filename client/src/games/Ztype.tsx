import { useEffect, useRef, useState } from 'react';
import { ZTYPE } from '../../../shared/config';
import { accuracy, advance, alive, levelAt, newZPlayer, typeKey, type Enemy, type ZPlayer } from '../../../shared/ztype';
import { move, subscribe } from '../net';
import { sfx } from '../audio';
import type { MatchInfo } from '../ui';

const COLORS = { basic: '#4cc9f0', fast: '#ffd166', armored: '#b794ff', boss: '#ff5d8f' };

export default function Ztype({ info }: { info: MatchInfo }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const press = useRef<(text: string) => void>(() => {});
  const [hud, setHud] = useState({ me: newZPlayer(), them: newZPlayer(), time: 0, focused: false });

  useEffect(() => {
    let wave: Enemy[] = [];
    let me: ZPlayer = newZPlayer(), them: ZPlayer = newZPlayer();
    let startAt = 0, pausedAt: number | null = null;
    const shots: { x: number; y: number; until: number }[] = [];
    const unsub = subscribe((m, at) => {
      if (m.t === 'ztype') { wave = m.wave; startAt = at - m.time; me = structuredClone(m.players[info.seat]); them = m.players[1 - info.seat]; pausedAt = null; }
      if (m.t === 'zscore') { them = m.players[1 - info.seat]; startAt = at - m.time; }
      if (m.t === 'paused') pausedAt = performance.now();
      if (m.t === 'resumed') pausedAt = null;
    });
    const now = () => (pausedAt ?? performance.now()) - startAt;
    const where = (e: Enemy, t: number) => ({ x: e.x, y: (t - e.spawn) / e.travel });

    press.current = (text: string) => {
      for (const k of text.toLowerCase()) {
        const t = now();
        if (!/^[a-z]$/.test(k) || t < 0 || t > ZTYPE.seconds * 1000 || pausedAt !== null) continue;
        const misses = me.misses;
        const hit = typeKey(me, wave, k, t);
        move({ a: 'key', k, at: Math.round(t) });
        if (hit !== null) { shots.push({ ...where(wave[hit], t), until: performance.now() + 160 }); sfx('hit'); }
        else if (me.misses > misses) sfx('bad');
      }
    };
    const key = (e: KeyboardEvent) => {
      // Physical keyboards type straight in; the input below handles on-screen keyboards.
      if (e.target === field.current || e.ctrlKey || e.metaKey || e.key.length !== 1) return;
      press.current(e.key);
    };
    addEventListener('keydown', key);

    let frame = 0, hudAt = 0;
    const render = (stamp: number) => {
      frame = requestAnimationFrame(render);
      const el = canvas.current;
      if (!el) return;
      const t = now();
      if (t >= 0) advance(me, wave, t);
      const dpr = Math.min(devicePixelRatio, 2);
      const w = el.clientWidth, h = el.clientHeight;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
      const c = el.getContext('2d')!;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = '#0c0a24';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#ffffff88';
      for (let i = 0; i < 50; i++) c.fillRect((i * 97) % w, (i * 53 + stamp / (20 + (i % 4) * 12)) % h, 1.5, 1.5);
      const ship = { x: w / 2, y: h - 18 };
      const px = (e: { x: number; y: number }) => ({ x: Math.max(50, Math.min(w - 50, e.x * w)), y: 14 + e.y * (h - 54) });
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      // Draw the target last so its word is never hidden.
      const list = alive(me, wave, t).sort((a) => (a.id === me.target ? 1 : -1));
      for (const e of list) {
        const p = px(where(e, t));
        const r = e.kind === 'boss' ? 22 : 11;
        c.fillStyle = COLORS[e.kind];
        c.beginPath(); c.moveTo(p.x, p.y + r); c.lineTo(p.x - r, p.y - r * 0.7); c.lineTo(p.x, p.y - r * 0.25); c.lineTo(p.x + r, p.y - r * 0.7); c.closePath(); c.fill();
        const target = e.id === me.target;
        const word = e.words[target ? me.word : 0];
        c.font = `bold ${e.kind === 'boss' ? 19 : 16}px ui-monospace, monospace`;
        const width = c.measureText(word).width;
        const wy = p.y + r + 13;
        c.fillStyle = target ? '#fff' : '#000c';
        c.beginPath(); c.roundRect(p.x - width / 2 - 6, wy - 11, width + 12, 22, 8); c.fill();
        const done = target ? me.typed : 0;
        c.textAlign = 'left';
        c.fillStyle = target ? '#16a34a' : '#fff';
        c.fillText(word.slice(0, done), p.x - width / 2, wy);
        c.fillStyle = target ? '#111' : '#fff';
        c.fillText(word.slice(done), p.x - width / 2 + c.measureText(word.slice(0, done)).width, wy);
        c.textAlign = 'center';
        if (e.words.length > 1 && (!target || me.word === 0)) { c.fillStyle = '#b794ff'; c.fillText('◆', p.x + width / 2 + 14, wy); }
      }
      c.strokeStyle = '#7dffb3';
      c.lineWidth = 3;
      for (const s of shots.filter((s) => s.until > stamp)) { const p = px(s); c.beginPath(); c.moveTo(ship.x, ship.y); c.lineTo(p.x, p.y); c.stroke(); }
      c.font = '30px sans-serif';
      c.fillText('🚀', ship.x, ship.y);
      if (t < 0) { c.fillStyle = '#fff'; c.font = '900 64px sans-serif'; c.fillText(String(Math.ceil(-t / 1000)), w / 2, h / 2); }
      if (me.health <= 0) { c.fillStyle = '#fff'; c.font = 'bold 20px sans-serif'; c.fillText('Ship down! Waiting for the timer…', w / 2, h / 2); }
      if (stamp - hudAt > 120) { hudAt = stamp; setHud({ me: { ...me }, them, time: Math.max(0, t), focused: document.activeElement === field.current }); }
    };
    frame = requestAnimationFrame(render);
    field.current?.focus();
    return () => { unsub(); cancelAnimationFrame(frame); removeEventListener('keydown', key); };
  }, [info.seat]);

  const { me, them, time, focused } = hud;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1" onPointerDown={(e) => { if (!(e.target as Element).closest('button')) { e.preventDefault(); field.current?.focus(); } }}>
      <div className="flex justify-between text-sm font-bold">
        <span>You {me.score}</span><span>⏱ {Math.max(0, Math.ceil(ZTYPE.seconds - time / 1000))}s</span><span>{info.players[1 - info.seat].username} {them.score}</span>
      </div>
      <div className="flex justify-between text-xs opacity-80">
        <span>{'❤️'.repeat(me.health) || '💀'}</span><span>Combo ×{me.combo}</span><span>{accuracy(me)}%</span><span>Lv {levelAt(time)}</span>
        <span>{them.health > 0 ? `them ❤${them.health}` : 'them 💀'}</span>
      </div>
      <canvas ref={canvas} className="min-h-0 w-full flex-1 rounded-2xl" />
      <input ref={field} aria-label="Type the words" className="field !py-2 text-center" placeholder={focused ? 'Type the words…' : 'Tap here to type'}
        autoCapitalize="none" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" inputMode="text"
        onChange={(e) => { press.current(e.target.value); e.target.value = ''; }} />
    </div>
  );
}
