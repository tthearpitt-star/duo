import express from 'express';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { WebSocketServer } from 'ws';
import { api } from './api';
import { userFrom } from './auth';
import { migrate } from './db';
import { connect, pairChanged } from './hub';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'",
  });
  next();
});
app.get('/healthz', (_req, res) => { res.send('ok'); });
app.use('/api', api((ids, ended) => { pairChanged(ids, ended).catch(console.error); }));
const dist = resolve('dist/client');
app.use(express.static(dist, { setHeaders: (res, path) => { if (path.includes('assets')) res.set('Cache-Control', 'public, max-age=31536000, immutable'); } }));
app.use((req, res, next) => (req.method === 'GET' ? res.sendFile(join(dist, 'index.html')) : next()));

const server = createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
server.on('upgrade', async (req, socket, head) => {
  try {
    const origin = req.headers.origin;
    const sameSite = !origin || new URL(origin).host === req.headers.host;
    const user = req.url === '/ws' && sameSite ? await userFrom(req.headers.cookie) : null;
    if (!user) return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => {
      (ws as any).alive = true;
      ws.on('pong', () => ((ws as any).alive = true));
      ws.on('error', () => ws.terminate());
      connect(user, ws).catch(console.error);
    });
  } catch (e) { console.error(e); socket.destroy(); }
});
// Drop dead phones quickly so presence stays truthful.
setInterval(() => wss.clients.forEach((ws: any) => {
  if (!ws.alive) return ws.terminate();
  ws.alive = false;
  ws.ping();
}), 15000);

await migrate();
const port = Number(process.env.PORT) || 3000;
server.listen(port, '0.0.0.0', () => console.log(`DUO listening on ${port}`));
