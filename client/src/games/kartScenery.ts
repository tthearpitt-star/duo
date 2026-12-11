import { nearest, type Track } from '../../../shared/kart';

/** A pre-painted picture of everything around the road, drawn once per track and stamped each frame. */
export interface Scenery { canvas: HTMLCanvasElement; x: number; y: number; w: number; h: number }

const SCALE = 0.6;
const MARGIN = 620;
const cache = new Map<number, Scenery>();

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Ctx = CanvasRenderingContext2D;
const shadow = (c: Ctx, x: number, y: number, r: number) => {
  c.fillStyle = 'rgba(40,40,80,0.16)';
  c.beginPath(); c.ellipse(x + r * 0.28, y + r * 0.4, r * 1.05, r * 0.82, 0, 0, 7); c.fill();
};
const disc = (c: Ctx, x: number, y: number, r: number, fill: string) => { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };

function tree(c: Ctx, x: number, y: number, r: number, colors: [string, string, string], rand: () => number) {
  shadow(c, x, y, r);
  disc(c, x, y, r, colors[0]);
  for (let i = 0; i < 5; i++) { const a = rand() * 6.28; disc(c, x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45, r * 0.55, colors[1]); }
  disc(c, x - r * 0.18, y - r * 0.22, r * 0.5, colors[2]);
  disc(c, x - r * 0.3, y - r * 0.35, r * 0.2, 'rgba(255,255,255,0.28)');
}

function bush(c: Ctx, x: number, y: number, r: number, colors: [string, string], rand: () => number) {
  shadow(c, x, y, r);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.28 + rand(); disc(c, x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.62, colors[0]); }
  disc(c, x, y, r * 0.7, colors[1]);
  disc(c, x - r * 0.22, y - r * 0.25, r * 0.28, 'rgba(255,255,255,0.3)');
}

function lollipop(c: Ctx, x: number, y: number, r: number, color: string) {
  shadow(c, x, y, r);
  c.strokeStyle = 'rgba(40,40,80,0.18)'; c.lineWidth = r * 0.16; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x + r * 0.2, y + r * 0.4); c.lineTo(x + r * 0.9, y + r * 1.3); c.stroke();
  disc(c, x, y, r, '#fff8fb');
  c.strokeStyle = color; c.lineWidth = r * 0.24;
  c.beginPath();
  for (let a = 0; a < 18; a += 0.25) { const k = (a / 18) * r * 0.86; c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); }
  c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = r * 0.07;
  c.beginPath(); c.arc(x, y, r * 0.95, 3.4, 4.5); c.stroke();
}

function gumdrop(c: Ctx, x: number, y: number, r: number, color: string) {
  shadow(c, x, y, r);
  disc(c, x, y, r, color);
  disc(c, x - r * 0.28, y - r * 0.3, r * 0.34, 'rgba(255,255,255,0.4)');
  c.fillStyle = 'rgba(255,255,255,0.7)';
  for (let i = 0; i < 9; i++) { const a = i * 2.4, k = r * (0.2 + (i % 3) * 0.22); c.fillRect(x + Math.cos(a) * k, y + Math.sin(a) * k, 2.4, 2.4); }
}

function pine(c: Ctx, x: number, y: number, r: number, colors: [string, string, string]) {
  shadow(c, x, y, r);
  [[1, colors[0]], [0.72, colors[1]], [0.42, colors[2]]].forEach(([k, col]) => {
    c.fillStyle = col as string; c.beginPath();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28, rr = r * (k as number) * (i % 2 ? 0.62 : 1); c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath(); c.fill();
  });
  disc(c, x, y, r * 0.08, '#ffe9a8');
}

function rock(c: Ctx, x: number, y: number, r: number, colors: [string, string], rand: () => number) {
  shadow(c, x, y, r);
  const pts: [number, number][] = [];
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28, k = r * (0.78 + rand() * 0.3); pts.push([x + Math.cos(a) * k, y + Math.sin(a) * k * 0.85]); }
  c.fillStyle = colors[0]; c.beginPath(); pts.forEach(([px, py]) => c.lineTo(px, py)); c.closePath(); c.fill();
  c.fillStyle = colors[1]; c.beginPath(); pts.slice(0, 5).forEach(([px, py]) => c.lineTo(x + (px - x) * 0.62 - r * 0.1, y + (py - y) * 0.62 - r * 0.12)); c.closePath(); c.fill();
}

function crystals(c: Ctx, x: number, y: number, r: number, colors: string[], rand: () => number) {
  shadow(c, x, y, r * 0.9);
  const n = 3 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + rand(), len = r * (0.7 + rand() * 0.6), w = r * 0.26;
    const bx = x + Math.cos(a) * r * 0.2, by = y + Math.sin(a) * r * 0.2, tx = bx + Math.cos(a) * len, ty = by + Math.sin(a) * len;
    const nx = -Math.sin(a) * w, ny = Math.cos(a) * w;
    c.fillStyle = colors[i % colors.length];
    c.beginPath(); c.moveTo(bx + nx, by + ny); c.lineTo(tx, ty); c.lineTo(bx - nx, by - ny); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.45)';
    c.beginPath(); c.moveTo(bx, by); c.lineTo(tx, ty); c.lineTo(bx + nx, by + ny); c.closePath(); c.fill();
  }
}

function pond(c: Ctx, x: number, y: number, rx: number, ry: number, rand: () => number) {
  const shape = (k: number, fill: string) => {
    c.fillStyle = fill; c.beginPath();
    for (let i = 0; i <= 24; i++) { const a = (i / 24) * 6.28, wob = 1 + Math.sin(a * 3 + x) * 0.1 + Math.sin(a * 5 + y) * 0.06; c.lineTo(x + Math.cos(a) * rx * k * wob, y + Math.sin(a) * ry * k * wob); }
    c.closePath(); c.fill();
  };
  shape(1.16, '#f3e6bd'); shape(1.04, '#8fd3ee'); shape(0.82, '#7bc4e6'); shape(0.5, '#9ddcf2');
  c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 2.5;
  for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(x + (rand() - 0.5) * rx * 0.8, y + (rand() - 0.5) * ry * 0.8, 9 + rand() * 9, 0.4, 2.2); c.stroke(); }
  for (let i = 0; i < 4; i++) {
    const px = x + (rand() - 0.5) * rx * 1.1, py = y + (rand() - 0.5) * ry * 1.1;
    c.fillStyle = '#58b86e'; c.beginPath(); c.moveTo(px, py); c.arc(px, py, 13, 0.5, 5.8); c.closePath(); c.fill();
    if (i % 2 === 0) { disc(c, px - 2, py - 2, 5, '#ffb3d1'); disc(c, px - 2, py - 2, 2, '#fff3a8'); }
  }
}

function flower(c: Ctx, x: number, y: number, r: number, color: string) {
  c.fillStyle = color;
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28; disc(c, x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.7, color); }
  disc(c, x, y, r * 0.6, '#fff3a8');
}

function mushroom(c: Ctx, x: number, y: number, r: number, cap: string) {
  shadow(c, x, y, r);
  disc(c, x, y, r, cap);
  c.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + 0.4; disc(c, x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.17, 'rgba(255,255,255,0.85)'); }
}

/** A little grandstand with a crowd, beside the start line. */
function grandstand(c: Ctx, track: Track, occupied: { x: number; y: number; r: number }[]) {
  const [a, b] = track.points;
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const cx = track.points.reduce((s, p) => s + p[0], 0) / track.points.length, cy = track.points.reduce((s, p) => s + p[1], 0) / track.points.length;
  const n = [-Math.sin(angle), Math.cos(angle)];
  const side = (a[0] - cx) * n[0] + (a[1] - cy) * n[1] > 0 ? 1 : -1;
  const dist = track.width / 2 + 82;
  const x = a[0] + n[0] * side * dist, y = a[1] + n[1] * side * dist;
  c.save();
  c.translate(x, y); c.rotate(angle);
  c.fillStyle = 'rgba(40,40,80,0.18)'; c.fillRect(-120, -26, 250, 66);
  c.fillStyle = '#fff'; c.fillRect(-124, -34, 248, 64);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 20; i++) {
    c.fillStyle = ['#ffb3d1', '#b9a8ff', '#ffe49a', '#9ee6c4', '#9fd8ff'][(i + row * 2) % 5];
    c.fillRect(-120 + i * 12.2, -30 + row * 18, 10, 14);
    c.fillStyle = ['#3a2a2a', '#7a4a32', '#f1c27d', '#222'][(i * 3 + row) % 4];
    c.beginPath(); c.arc(-115 + i * 12.2, -24 + row * 18, 4.2, 0, 7); c.fill();
  }
  c.fillStyle = '#ff7aa2'; c.fillRect(-130, -42, 260, 12);
  c.fillStyle = '#fff';
  for (let i = 0; i < 13; i++) c.fillRect(-130 + i * 20, -42, 10, 12);
  c.restore();
  for (let k = -1; k <= 1; k++) occupied.push({ x: x + Math.cos(angle) * k * 100, y: y + Math.sin(angle) * k * 100, r: 90 });
}

type Placer = (c: Ctx, x: number, y: number, r: number, rand: () => number) => void;
interface Kit { count: number; items: { weight: number; r: [number, number]; draw: Placer }[]; mottle: [string, string]; tuft: string; flowers: string[] }

const KITS: Kit[] = [
  { // Candy Oval
    count: 1100, mottle: ['rgba(255,255,255,0.22)', 'rgba(70,160,110,0.18)'], tuft: 'rgba(40,120,80,0.35)', flowers: ['#ff8fb3', '#ffffff', '#ffe066', '#c9a7ff'],
    items: [
      { weight: 3, r: [38, 58], draw: (c, x, y, r, rand) => lollipop(c, x, y, r, ['#ff5c93', '#7a6bff', '#ffb02e', '#2cc9a0'][Math.floor(rand() * 4)]) },
      { weight: 4, r: [22, 34], draw: (c, x, y, r, rand) => gumdrop(c, x, y, r, ['#ff8fb3', '#8fd8ff', '#ffe38a', '#b9f0b0', '#d0a8ff'][Math.floor(rand() * 5)]) },
      { weight: 2, r: [30, 46], draw: (c, x, y, r, rand) => bush(c, x, y, r, ['#ffc2dd', '#ffe3f0'], rand) },
      { weight: 1, r: [60, 84], draw: (c, x, y, _r, rand) => pond(c, x, y, 70 + rand() * 30, 48 + rand() * 20, rand) },
    ],
  },
  { // Bean Bend
    count: 1200, mottle: ['rgba(255,255,255,0.2)', 'rgba(40,120,130,0.18)'], tuft: 'rgba(30,110,110,0.38)', flowers: ['#ffffff', '#ffe066', '#ffb3d1', '#b9d8ff'],
    items: [
      { weight: 4, r: [34, 54], draw: (c, x, y, r, rand) => tree(c, x, y, r, ['#2f8f5b', '#3fae6c', '#6fd08c'], rand) },
      { weight: 3, r: [22, 34], draw: (c, x, y, r, rand) => bush(c, x, y, r, ['#3f9d69', '#58bf82'], rand) },
      { weight: 2, r: [24, 40], draw: (c, x, y, r, rand) => rock(c, x, y, r, ['#a3b0b8', '#c9d3d8'], rand) },
      { weight: 1.4, r: [70, 96], draw: (c, x, y, _r, rand) => pond(c, x, y, 80 + rand() * 40, 52 + rand() * 24, rand) },
    ],
  },
  { // Twisty Peaks
    count: 1200, mottle: ['rgba(255,255,255,0.2)', 'rgba(110,70,170,0.18)'], tuft: 'rgba(100,70,150,0.38)', flowers: ['#ffd1ec', '#ffffff', '#9fe8ff', '#ffe49a'],
    items: [
      { weight: 4, r: [34, 54], draw: (c, x, y, r) => pine(c, x, y, r, ['#5b3f93', '#7757b8', '#9a7cd6']) },
      { weight: 3, r: [26, 44], draw: (c, x, y, r, rand) => crystals(c, x, y, r, ['#b894ff', '#8fd8ff', '#ff9ad5'], rand) },
      { weight: 2.5, r: [24, 42], draw: (c, x, y, r, rand) => rock(c, x, y, r, ['#8e86a8', '#b6afcc'], rand) },
      { weight: 1.5, r: [14, 22], draw: (c, x, y, r, rand) => mushroom(c, x, y, r, ['#ff6b8b', '#ffa94d', '#ff8fb3'][Math.floor(rand() * 3)]) },
    ],
  },
];

export function sceneryFor(index: number, track: Track): Scenery {
  const hit = cache.get(index);
  if (hit) return hit;
  const xs = track.points.map((p) => p[0]), ys = track.points.map((p) => p[1]);
  const x0 = Math.min(...xs) - MARGIN, y0 = Math.min(...ys) - MARGIN;
  const w = Math.max(...xs) + MARGIN - x0, h = Math.max(...ys) + MARGIN - y0;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * SCALE); canvas.height = Math.round(h * SCALE);
  const c = canvas.getContext('2d')!;
  c.scale(SCALE, SCALE); c.translate(-x0, -y0);
  const kit = KITS[index % KITS.length];
  const rand = random(7919 * (index + 3));

  c.fillStyle = track.grass; c.fillRect(x0, y0, w, h);
  // Soft patches of light and shade, then little tufts of grass
  for (let i = 0; i < 260; i++) {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    const px = x0 + rand() * w, py = y0 + rand() * h, r = 60 + rand() * 120;
    c.save(); c.translate(px, py); c.scale(r, r * 0.7);
    g.addColorStop(0, kit.mottle[i % 2]); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore();
  }
  c.strokeStyle = kit.tuft; c.lineWidth = 2; c.lineCap = 'round';
  for (let i = 0; i < 2600; i++) {
    const px = x0 + rand() * w, py = y0 + rand() * h;
    c.beginPath(); c.moveTo(px - 4, py + 5); c.lineTo(px - 5, py - 3); c.moveTo(px, py + 5); c.lineTo(px, py - 6); c.moveTo(px + 4, py + 5); c.lineTo(px + 5, py - 3); c.stroke();
  }

  const occupied: { x: number; y: number; r: number }[] = [];
  grandstand(c, track, occupied);
  const total = kit.items.reduce((s, i) => s + i.weight, 0);
  const free = (x: number, y: number, r: number, gap: number) => nearest(track, x, y).dist > track.width / 2 + gap + r && occupied.every((o) => Math.hypot(o.x - x, o.y - y) > o.r + r + 8);

  // Flowers first (they sit under everything), then the big things from the back of the picture to the front
  for (let i = 0; i < 700; i++) {
    const px = x0 + rand() * w, py = y0 + rand() * h, r = 4 + rand() * 4;
    if (nearest(track, px, py).dist > track.width / 2 + 28) flower(c, px, py, r, kit.flowers[Math.floor(rand() * kit.flowers.length)]);
  }
  const placed: { x: number; y: number; r: number; draw: Placer }[] = [];
  for (let i = 0; i < kit.count; i++) {
    let pick = rand() * total, item = kit.items[0];
    for (const it of kit.items) { pick -= it.weight; if (pick <= 0) { item = it; break; } }
    const r = item.r[0] + rand() * (item.r[1] - item.r[0]);
    const px = x0 + rand() * w, py = y0 + rand() * h;
    // Close to the road the things are small; far out they can be big.
    if (free(px, py, r, 34)) { const o = { x: px, y: py, r }; occupied.push(o); placed.push({ ...o, draw: item.draw }); }
  }
  placed.sort((p, q) => p.y - q.y).forEach((p) => p.draw(c, p.x, p.y, p.r, rand));

  const made = { canvas, x: x0, y: y0, w, h };
  cache.set(index, made);
  return made;
}

/** A soft blob used for the clouds drifting over the course. */
let cloud: HTMLCanvasElement | null = null;
export function cloudShadow() {
  if (cloud) return cloud;
  cloud = document.createElement('canvas');
  cloud.width = 256; cloud.height = 160;
  const c = cloud.getContext('2d')!;
  for (const [x, y, r] of [[90, 90, 60], [140, 70, 62], [185, 95, 50], [120, 105, 52]]) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(40,40,90,0.13)'); g.addColorStop(1, 'rgba(40,40,90,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  }
  return cloud;
}
