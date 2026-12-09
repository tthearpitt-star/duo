export async function api<T = any>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, body === undefined ? undefined : { method: 'POST', headers: { 'content-type': 'application/json', 'x-duo': '1' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? 'Something went wrong'), { status: res.status });
  return data;
}

type Listener = (m: any, at: number) => void;
const STATE = new Set(['spell', 'kart', 'spider', 'ztype']);
const listeners = new Set<Listener>();
// The latest full game message is replayed to a screen that mounts just after it arrived.
let last: { m: any; at: number } | null = null;
let ws: WebSocket | null = null;
let wanted = false;
let retry: number | undefined;

function emit(m: any) {
  const at = performance.now();
  if (m.t === 'match') last = null;
  if (STATE.has(m.t)) last = { m, at };
  listeners.forEach((l) => l(m, at));
}
function open() {
  clearTimeout(retry);
  if (!wanted || (ws && ws.readyState <= 1)) return;
  const sock = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws = sock;
  sock.onopen = () => { emit({ t: 'online' }); visibility(); };
  sock.onmessage = (e) => emit(JSON.parse(e.data));
  sock.onclose = (e) => {
    if (ws !== sock) return;
    emit({ t: 'offline' });
    if (wanted && e.code !== 4000) retry = window.setTimeout(open, 1500);
  };
}
const visibility = () => send({ t: 'visibility', hidden: document.hidden });
document.addEventListener('visibilitychange', () => { visibility(); if (!document.hidden) open(); });

export const send = (m: unknown) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
export const move = (m: object) => send({ t: 'game', ...m });
export function connectLive() { wanted = true; open(); }
export function disconnectLive() { wanted = false; last = null; ws?.close(); ws = null; }
export function subscribe(l: Listener) {
  listeners.add(l);
  if (last) l(last.m, last.at);
  return () => { listeners.delete(l); };
}
