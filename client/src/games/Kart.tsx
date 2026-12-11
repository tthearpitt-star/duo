import { useEffect, useRef, useState } from 'react';
import { STEP, TRACKS, progress, stepKart, type Input, type Kart as K } from '../../../shared/kart';
import { move, subscribe } from '../net';
import { sfx } from '../audio';
import type { MatchInfo, Profile } from '../ui';
import { cloudShadow, sceneryFor } from './kartScenery';

const fmt = (ms: number) => `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(1).padStart(4, '0')}`;

function drawKart(c: CanvasRenderingContext2D, k: K, p: Profile) {
  c.save();
  c.translate(k.x, k.y);
  c.rotate(k.angle);
  const wheel = p.kart_style === 'buggy' ? 10 : 7;
  c.fillStyle = 'rgba(40,30,70,0.2)';
  c.beginPath(); c.roundRect(-16, -9, 38, 26, 11); c.fill();
  c.fillStyle = '#1f2233';
  for (const [x, y] of [[-14, -14], [10, -14], [-14, 14], [10, 14]]) c.fillRect(x - 3, y - wheel / 2, wheel + 3, wheel);
  c.fillStyle = p.kart_color;
  c.beginPath();
  if (p.kart_style === 'rocket') { c.moveTo(24, 0); c.lineTo(4, -12); c.lineTo(-20, -12); c.lineTo(-20, 12); c.lineTo(4, 12); c.closePath(); }
  else c.roundRect(-19, -12, 38, 24, p.kart_style === 'buggy' ? 4 : 11);
  c.fill();
  c.rotate(-k.angle);
  // The driver's head, seen from above-front
  const girl = p.avatar === 'girl';
  c.fillStyle = '#1d1216';
  if (girl) { c.beginPath(); c.ellipse(0, 3, 11, 12, 0, 0, 7); c.fill(); }
  c.fillStyle = '#f8d2bf';
  c.beginPath(); c.arc(0, 1, 8.5, 0, 7); c.fill();
  c.fillStyle = '#1d1216';
  c.beginPath(); c.arc(0, -1.5, 9.2, Math.PI, 0); c.fill();
  c.fillRect(-9, -2, 4, 4); c.fillRect(5, -2, 4, 4);
  c.fillStyle = '#24120f';
  c.fillRect(-4.5, 1.5, 2, 3); c.fillRect(2.5, 1.5, 2, 3);
  c.restore();
}

export default function Kart({ info }: { info: MatchInfo }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<Input>({ left: false, right: false, gas: false });
  const [hud, setHud] = useState({ time: 0, lap: 1, laps: 1, place: 1, count: '', name: '' });

  useEffect(() => {
    let meta: { track: number; laps: number } | null = null;
    let startAt = 0;
    let local: K | null = null;
    const snaps: { at: number; karts: K[] }[] = [];
    const unsub = subscribe((m, at) => {
      if (m.t === 'kart') {
        meta = m;
        startAt = at + m.countdown;
        local = { ...m.karts[info.seat] };
        snaps.length = 0;
        snaps.push({ at, karts: m.karts });
      }
      if (m.t === 'karts' && local && meta) {
        snaps.push({ at, karts: m.karts });
        if (snaps.length > 12) snaps.shift();
        // Gently pull the predicted kart towards where the server says it is.
        const s: K = m.karts[info.seat];
        const tx = s.x + Math.cos(s.angle) * s.speed * 0.06, ty = s.y + Math.sin(s.angle) * s.speed * 0.06;
        const far = Math.hypot(tx - local.x, ty - local.y) > 90;
        const blend = far ? 1 : 0.15;
        local.x += (tx - local.x) * blend;
        local.y += (ty - local.y) * blend;
        local.angle += (s.angle - local.angle) * blend;
        local.speed += (s.speed - local.speed) * 0.3;
        Object.assign(local, { lap: s.lap, checkpoint: s.checkpoint, finished: s.finished, lapTimes: s.lapTimes });
      }
    });

    const sendInput = () => move({ a: 'drive', ...input.current });
    const keys: Record<string, keyof Input> = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'gas', w: 'gas', ' ': 'gas' };
    const key = (e: KeyboardEvent) => {
      const k = keys[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!k) return;
      e.preventDefault();
      input.current[k] = e.type === 'keydown';
      sendInput();
    };
    addEventListener('keydown', key);
    addEventListener('keyup', key);
    const heartbeat = setInterval(sendInput, 100);

    let frame = 0, previous = performance.now(), carry = 0, hudAt = 0, lastCount = '';
    const render = (now: number) => {
      frame = requestAnimationFrame(render);
      const el = canvas.current;
      if (!el || !meta || !local) return;
      const track = TRACKS[meta.track];
      carry = Math.min(0.2, carry + (now - previous) / 1000);
      previous = now;
      // Stop predicting if updates stop (game paused or connection lost).
      const live = snaps.length > 0 && now - snaps[snaps.length - 1].at < 500;
      while (carry >= STEP) {
        carry -= STEP;
        if (now >= startAt && live) stepKart(local, input.current, track, meta.laps, now - startAt);
      }
      // Partner is drawn 100ms in the past, interpolated between two server updates.
      const when = now - 100;
      const b = snaps.find((s) => s.at >= when) ?? snaps[snaps.length - 1];
      const a = snaps[Math.max(0, snaps.indexOf(b) - 1)];
      const f = b.at === a.at ? 1 : Math.max(0, Math.min(1, (when - a.at) / (b.at - a.at)));
      const ka = a.karts[1 - info.seat], kb = b.karts[1 - info.seat];
      const other = { ...kb, x: ka.x + (kb.x - ka.x) * f, y: ka.y + (kb.y - ka.y) * f, angle: ka.angle + (kb.angle - ka.angle) * f };

      const dpr = Math.min(devicePixelRatio, 2);
      const w = el.clientWidth, h = el.clientHeight;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
      const c = el.getContext('2d')!;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = track.grass;
      c.fillRect(0, 0, w, h);
      c.save();
      c.translate(w / 2, h * 0.68);
      const zoom = Math.min(1.1, w / 420);
      c.scale(zoom, zoom);
      c.rotate(-local.angle - Math.PI / 2);
      c.translate(-local.x, -local.y);
      const road = () => { c.beginPath(); track.points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
      c.lineJoin = 'round';
      const scenery = sceneryFor(meta.track, track);
      c.drawImage(scenery.canvas, scenery.x, scenery.y, scenery.w, scenery.h);
      // Soft shadow, then red and white kerbs, then the tarmac with its centre dashes
      road(); c.strokeStyle = 'rgba(40,30,70,0.16)'; c.lineWidth = track.width + 34; c.stroke();
      road(); c.strokeStyle = '#fff8f4'; c.lineWidth = track.width + 16; c.stroke();
      road(); c.strokeStyle = '#ff6f98'; c.lineWidth = track.width + 16; c.setLineDash([26, 26]); c.stroke(); c.setLineDash([]);
      road(); c.strokeStyle = '#6a6485'; c.lineWidth = track.width; c.stroke();
      road(); c.strokeStyle = 'rgba(255,255,255,0.1)'; c.lineWidth = track.width * 0.5; c.stroke();
      road(); c.strokeStyle = '#fff8f4aa'; c.lineWidth = 4; c.setLineDash([18, 24]); c.stroke(); c.setLineDash([]);
      const [p0, p1] = track.points;
      c.save();
      c.translate(p0[0], p0[1]);
      c.rotate(Math.atan2(p1[1] - p0[1], p1[0] - p0[0]));
      const cell = 12;
      for (let row = 0; row * cell < track.width; row++) for (let col = 0; col < 2; col++) {
        c.fillStyle = (row + col) % 2 ? '#111' : '#fff';
        c.fillRect(col * cell, -track.width / 2 + row * cell, cell, cell);
      }
      c.restore();
      drawKart(c, other, info.players[1 - info.seat]);
      drawKart(c, local, info.players[info.seat]);
      c.restore();
      // Clouds drifting past overhead
      const blob = cloudShadow();
      for (let i = 0; i < 4; i++) {
        const cx = (((now / 1000) * (14 + i * 5) + i * 230) % (w + 600)) - 300, cy = ((i * 241 + now / 90) % (h + 400)) - 200;
        c.drawImage(blob, cx, cy, 300 + i * 40, 190 + i * 24);
      }
      // Mini map
      c.save();
      c.translate(8, 8);
      c.scale(0.07, 0.07);
      road(); c.strokeStyle = '#ffffffcc'; c.lineWidth = 60; c.stroke();
      [other, local].forEach((k, i) => { c.fillStyle = info.players[i ? info.seat : 1 - info.seat].kart_color; c.beginPath(); c.arc(k.x, k.y, 55, 0, 7); c.fill(); });
      c.restore();

      if (now - hudAt > 100) {
        hudAt = now;
        const wait = startAt - now;
        const count = wait > 0 ? String(Math.min(3, Math.ceil(wait / 1000))) : wait > -800 ? 'GO!' : local.finished !== null ? 'Finished!' : '';
        if (count !== lastCount && count) sfx('tick');
        lastCount = count;
        setHud({ time: local.finished ?? Math.max(0, -wait), lap: Math.min(meta.laps, local.lap + 1), laps: meta.laps, place: progress(local, track) >= progress(other, track) ? 1 : 2, count, name: track.name });
      }
    };
    frame = requestAnimationFrame(render);
    return () => { unsub(); cancelAnimationFrame(frame); clearInterval(heartbeat); removeEventListener('keydown', key); removeEventListener('keyup', key); };
  }, [info.seat]);

  const pad = (k: keyof Input, label: string, extra = '') => {
    const set = (v: boolean) => { input.current[k] = v; move({ a: 'drive', ...input.current }); };
    return (
      <button aria-label={k} className={`btn-soft h-20 text-3xl active:!bg-blush ${extra}`} style={{ touchAction: 'none' }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); set(true); }} onPointerUp={() => set(false)} onPointerCancel={() => set(false)} onLostPointerCapture={() => set(false)} onContextMenu={(e) => e.preventDefault()}>
        {label}
      </button>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex justify-between px-1 text-sm font-extrabold">
        <span>{hud.place === 1 ? '🥇 1st' : '🥈 2nd'}</span><span>Lap {hud.lap}/{hud.laps}</span><span>⏱ {fmt(hud.time)}</span>
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-3xl">
        <canvas ref={canvas} className="h-full w-full" />
        {hud.count && <div className="absolute inset-x-0 top-1/4 text-center font-display text-7xl font-black text-white drop-shadow-[0_5px_0_#cf4a74]">{hud.count}</div>}
        <div className="chip absolute right-2 top-2">{hud.name}</div>
      </div>
      <div className="grid grid-cols-4 gap-2">{pad('left', '◀')}{pad('right', '▶')}{pad('gas', 'GO', 'btn-green col-span-2 !border-0 !text-white font-black')}</div>
    </div>
  );
}
