/** The dreamy night sky behind Z-Type: nebulae, a ringed planet, a moon, twinkling stars and the odd shooting star. */
let cached: { w: number; h: number; dpr: number; canvas: HTMLCanvasElement } | null = null;

function seeded(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

function build(w: number, h: number, dpr: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const c = canvas.getContext('2d')!;
  c.scale(dpr, dpr);
  const rand = seeded(42);
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#171243'); sky.addColorStop(0.55, '#33205f'); sky.addColorStop(1, '#5a2f78');
  c.fillStyle = sky; c.fillRect(0, 0, w, h);

  const cloud = (x: number, y: number, r: number, rgb: string, a: number) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  };
  for (let i = 0; i < 14; i++) cloud(rand() * w, rand() * h, 70 + rand() * 120, ['255,128,190', '96,214,232', '170,140,255', '255,170,140'][i % 4], 0.12 + rand() * 0.08);

  for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(255,255,255,${0.2 + rand() * 0.35})`; c.fillRect(rand() * w, rand() * h, 1.2, 1.2); }

  const u = Math.min(w, h * 0.7);
  // Small teal planet
  const tx = w * 0.3, ty = h * 0.1, tr = u * 0.035;
  let g = c.createRadialGradient(tx - tr * 0.4, ty - tr * 0.4, tr * 0.1, tx, ty, tr);
  g.addColorStop(0, '#d6fff2'); g.addColorStop(1, '#4fc7b3');
  c.fillStyle = g; c.beginPath(); c.arc(tx, ty, tr, 0, 7); c.fill();
  // Moon with craters
  const mx = w * 0.15, my = h * 0.33, mr = u * 0.06;
  g = c.createRadialGradient(mx - mr * 0.4, my - mr * 0.4, mr * 0.1, mx, my, mr);
  g.addColorStop(0, '#fffbe8'); g.addColorStop(1, '#e8d9b0');
  cloud(mx, my, mr * 2.4, '255,244,200', 0.18);
  c.fillStyle = g; c.beginPath(); c.arc(mx, my, mr, 0, 7); c.fill();
  c.fillStyle = 'rgba(190,170,130,0.35)';
  for (const [dx, dy, r] of [[-0.3, -0.2, 0.22], [0.3, 0.1, 0.17], [-0.05, 0.4, 0.14], [0.1, -0.45, 0.1]]) { c.beginPath(); c.arc(mx + dx * mr, my + dy * mr, r * mr, 0, 7); c.fill(); }
  // Ringed planet
  const px = w * 0.76, py = h * 0.2, pr = u * 0.11;
  cloud(px, py, pr * 2.4, '255,150,200', 0.2);
  const ring = (front: boolean) => {
    c.save(); c.translate(px, py); c.rotate(-0.35); c.scale(1, 0.28);
    c.strokeStyle = front ? 'rgba(255,224,236,0.85)' : 'rgba(255,224,236,0.5)'; c.lineWidth = pr * 0.2;
    c.beginPath(); c.arc(0, 0, pr * 1.65, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2); c.stroke();
    c.strokeStyle = 'rgba(190,170,255,0.55)'; c.lineWidth = pr * 0.07;
    c.beginPath(); c.arc(0, 0, pr * 1.95, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2); c.stroke();
    c.restore();
  };
  ring(false);
  g = c.createRadialGradient(px - pr * 0.4, py - pr * 0.4, pr * 0.1, px, py, pr);
  g.addColorStop(0, '#ffe2cf'); g.addColorStop(0.6, '#ff9dbd'); g.addColorStop(1, '#b46bd6');
  c.fillStyle = g; c.beginPath(); c.arc(px, py, pr, 0, 7); c.fill();
  c.save(); c.beginPath(); c.arc(px, py, pr, 0, 7); c.clip();
  c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = pr * 0.12;
  for (const k of [-0.45, -0.1, 0.3]) { c.beginPath(); c.moveTo(px - pr, py + pr * k); c.quadraticCurveTo(px, py + pr * (k + 0.15), px + pr, py + pr * k); c.stroke(); }
  c.restore();
  ring(true);
  return canvas;
}

export function drawSpace(c: CanvasRenderingContext2D, w: number, h: number, ms: number, dpr: number) {
  if (!cached || cached.w !== w || cached.h !== h || cached.dpr !== dpr) cached = { w, h, dpr, canvas: build(w, h, dpr) };
  c.drawImage(cached.canvas, 0, 0, w, h);
  const t = ms / 1000;
  // Three layers of stars sliding down at different speeds
  for (const [n, speed, size, alpha] of [[44, 7, 1.1, 0.5], [26, 16, 1.7, 0.7], [12, 32, 2.3, 0.9]] as const) {
    for (let i = 0; i < n; i++) {
      c.fillStyle = `rgba(255,250,235,${alpha * (0.65 + 0.35 * Math.sin(t * 2.2 + i * 1.7))})`;
      c.fillRect((i * 97.3 + size * 31) % w, (i * 53.7 + t * speed) % h, size, size);
    }
  }
  // A few sparkles that pulse
  for (let i = 0; i < 7; i++) {
    const x = (i * 131 + 40) % w, y = (i * 89 + 30) % (h * 0.8), s = 3 + 3 * Math.abs(Math.sin(t * 1.3 + i * 2));
    c.fillStyle = ['#fff4b8', '#ffd1ec', '#c9f3ff'][i % 3];
    c.beginPath(); c.moveTo(x, y - s); c.quadraticCurveTo(x, y, x + s, y); c.quadraticCurveTo(x, y, x, y + s); c.quadraticCurveTo(x, y, x - s, y); c.quadraticCurveTo(x, y, x, y - s); c.fill();
  }
  // A shooting star every few seconds
  const phase = (t % 7) / 7;
  if (phase < 0.1) {
    const k = phase / 0.1, x = w * 0.9 - k * w * 0.7, y = h * 0.08 + k * h * 0.3;
    const trail = c.createLinearGradient(x, y, x + 70, y - 28);
    trail.addColorStop(0, 'rgba(255,255,255,0.9)'); trail.addColorStop(1, 'rgba(255,255,255,0)');
    c.strokeStyle = trail; c.lineWidth = 2.2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + 70, y - 28); c.stroke();
  }
}
