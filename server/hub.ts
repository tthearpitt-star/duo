// Live connections: presence, invitations, reactions and running matches.
import { randomUUID } from 'node:crypto';
import type { WebSocket } from 'ws';
import { GAMES, INVITE_SECONDS, RECONNECT_SECONDS, REACTIONS, KART_COLORS, THEME_COUNT, type Difficulty, type GameType } from '../shared/config';
import { partnerOf, publicProfile } from './api';
import { limited } from './auth';
import { q } from './db';
import { createMatch, type Match, type Options, type Outcome, type Seat } from './matches';

interface Room { theme: number; id: string; game: GameType; players: (string | null)[]; match: Match; opt: Options; profiles: any[]; drop?: NodeJS.Timeout }
interface Invite { id: string; from: string; to: string; game: GameType; opt: Options; timer: NodeJS.Timeout }

const sockets = new Map<string, Set<WebSocket>>();
const hidden = new WeakSet<WebSocket>();
const rooms = new Map<string, Room>(); // by user id
const invites = new Map<string, Invite>();
const lastTheme = new Map<string, number>();

/** Random arena, never the same one twice in a row. */
function nextTheme(a: string, b: string | null) {
  const used = [lastTheme.get(a), b ? lastTheme.get(b) : undefined];
  const free = Array.from({ length: THEME_COUNT }, (_, i) => i).filter((i) => !used.includes(i));
  const theme = free[Math.floor(Math.random() * free.length)];
  lastTheme.set(a, theme);
  if (b) lastTheme.set(b, theme);
  return theme;
}

const send = (user: string | null, data: any) => {
  if (!user) return;
  const text = JSON.stringify(data);
  sockets.get(user)?.forEach((ws) => ws.readyState === 1 && ws.send(text));
};

/** online = looking at the app, away = tab in background, playing = in a match. */
function status(user: string) {
  const set = sockets.get(user);
  if (!set?.size) return { state: 'offline' };
  const room = rooms.get(user);
  if (room) return { state: 'playing', game: room.game };
  return { state: [...set].some((ws) => !hidden.has(ws)) ? 'online' : 'away' };
}
async function announce(user: string) {
  const partner = await partnerOf(user);
  if (!partner) return send(user, { t: 'presence', partner: { state: 'offline' } });
  send(partner, { t: 'presence', partner: status(user) });
  send(user, { t: 'presence', partner: status(partner) });
}

function options(m: any, robot: boolean): Options {
  const difficulty: Difficulty = ['easy', 'medium', 'hard'].includes(m.difficulty) ? m.difficulty : 'medium';
  return { robot, difficulty, track: [0, 1, 2].includes(m.track) ? m.track : 0, length: ['short', 'medium', 'long'].includes(m.length) ? m.length : 'short' };
}

const ROBOT = { id: null, username: 'Robo', avatar: '🤖', kart_color: '#9aa5b1', kart_style: 'classic' };
const intro = (room: Room, seat: Seat) => ({ t: 'match', id: room.id, game: room.game, seat, players: room.profiles, robot: room.opt.robot, difficulty: room.opt.difficulty, theme: room.theme });

async function startMatch(game: GameType, a: string, b: string | null, opt: Options, restoreId?: string) {
  if (rooms.has(a) || (b && rooms.has(b))) return;
  const room = { id: restoreId ?? randomUUID(), game, players: [a, b], opt, theme: nextTheme(a, b) } as Room;
  rooms.set(a, room);
  if (b) rooms.set(b, room);
  try {
    room.profiles = [await publicProfile(a), b ? await publicProfile(b) : ROBOT];
    // Two karts of one colour are impossible to tell apart, so the second gets another for this match.
    const [one, two] = room.profiles;
    if (one.kart_color === two.kart_color) room.profiles[1] = { ...two, kart_color: KART_COLORS.find((c) => c !== one.kart_color) };
    await q(`INSERT INTO duo.game_sessions (id, player_one, player_two, game_type, difficulty) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING`,
      [room.id, a, b, game, b ? null : opt.difficulty]);
  } catch (e) { rooms.delete(a); if (b) rooms.delete(b); throw e; }
  // Saves are chained so an older state can never overwrite a newer one.
  let saving: Promise<unknown> = Promise.resolve();
  room.match = createMatch(game, {
    send: (seat, data) => send(room.players[seat], data),
    all: (data) => room.players.forEach((p) => send(p, data)),
    save: (state) => {
      const json = JSON.stringify(state);
      saving = saving.then(() => q('UPDATE duo.game_sessions SET current_state=$2, updated_at=now() WHERE id=$1', [room.id, json])).catch(console.error);
    },
    end: (o) => { saving = saving.then(() => endMatch(room, o)).catch(console.error); },
  }, opt);
  room.players.forEach((p, seat) => send(p, intro(room, seat as Seat)));
  room.match.start();
  for (const p of room.players) if (p) await announce(p);
}

function release(room: Room) {
  clearTimeout(room.drop);
  room.match.dispose();
  room.players.forEach((p) => p && rooms.get(p) === room && rooms.delete(p));
}

async function endMatch(room: Room, o: Outcome) {
  release(room);
  const winnerId = o.winner === null ? null : room.players[o.winner];
  try {
    await q(`UPDATE duo.game_sessions SET status='completed', updated_at=now() WHERE id=$1`, [room.id]);
    await q(`INSERT INTO duo.match_results (session_id, winner_id, is_draw, player_one_score, player_two_score) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (session_id) DO NOTHING`,
      [room.id, winnerId, o.winner === null, o.scores[0], o.scores[1]]);
  } catch (e) { console.error(e); }
  room.players.forEach((p) => send(p, { t: 'over', winner: o.winner, scores: o.scores, detail: o.detail }));
  for (const p of room.players) if (p) await announce(p);
}

async function abandon(room: Room, by: string, reason: string) {
  release(room);
  await q(`UPDATE duo.game_sessions SET status='abandoned', updated_at=now() WHERE id=$1`, [room.id]);
  room.players.forEach((p) => p !== by && send(p, { t: 'abandoned', reason }));
  send(by, { t: 'left' });
  for (const p of room.players) if (p) await announce(p);
}

function dropInvite(inv: Invite, result: 'declined' | 'expired' | 'cancelled' | 'accepted') {
  clearTimeout(inv.timer);
  invites.delete(inv.id);
  q('UPDATE duo.invitations SET status=$2 WHERE id=$1', [inv.id, result]).catch(console.error);
  for (const u of [inv.from, inv.to]) send(u, { t: 'invite-closed', id: inv.id, result });
}

const inviteView = (inv: Invite, from: any) => ({ t: 'invite', id: inv.id, from, game: inv.game, seconds: INVITE_SECONDS });

async function invite(from: string, m: any) {
  const to = await partnerOf(from);
  if (!to) return send(from, { t: 'toast', text: 'Pair with your partner first' });
  const s = status(to);
  if (s.state === 'offline') return send(from, { t: 'toast', text: 'Your partner is offline. Try the robot!' });
  if (s.state === 'playing') return send(from, { t: 'toast', text: `Your partner is playing ${GAMES[s.game!].name}` });
  if (rooms.has(from)) return;
  for (const inv of invites.values()) if ([inv.from, inv.to].includes(from) || [inv.from, inv.to].includes(to)) dropInvite(inv, 'cancelled');
  const [row] = await q(`INSERT INTO duo.invitations (sender_id, receiver_id, game_type, expires_at) VALUES ($1,$2,$3, now() + interval '${INVITE_SECONDS} seconds') RETURNING id`, [from, to, m.game]);
  const inv: Invite = { id: row.id, from, to, game: m.game, opt: options(m, false), timer: setTimeout(() => dropInvite(inv, 'expired'), INVITE_SECONDS * 1000) };
  invites.set(inv.id, inv);
  send(from, { t: 'invite-sent', id: inv.id, game: inv.game, seconds: INVITE_SECONDS });
  send(to, inviteView(inv, await publicProfile(from)));
}

async function handle(user: string, ws: WebSocket, m: any) {
  const room = rooms.get(user);
  switch (m.t) {
    case 'visibility': m.hidden ? hidden.add(ws) : hidden.delete(ws); return announce(user);
    case 'invite': return GAMES[m.game as GameType] && invite(user, m);
    case 'robot': return GAMES[m.game as GameType] && startMatch(m.game, user, null, options(m, true));
    case 'answer': {
      const inv = invites.get(m.id);
      if (!inv || inv.to !== user) return;
      if (!m.accept) return dropInvite(inv, 'declined');
      if (rooms.has(inv.from) || rooms.has(inv.to) || !sockets.has(inv.from) || (await partnerOf(inv.from)) !== user) return dropInvite(inv, 'cancelled');
      if (!invites.has(inv.id)) return;
      dropInvite(inv, 'accepted');
      return startMatch(inv.game, inv.from, inv.to, inv.opt);
    }
    case 'cancel': { const inv = invites.get(m.id); return inv?.from === user && dropInvite(inv, 'cancelled'); }
    case 'game': return room?.match?.input(room.players.indexOf(user) as Seat, m);
    case 'leave': return room?.match && abandon(room, user, 'Your partner left the game');
    case 'react': {
      if (!REACTIONS.includes(m.r) || limited(`react:${user}`, 8, 10000)) return;
      const partner = await partnerOf(user);
      return send(partner, { t: 'react', r: m.r });
    }
  }
}

export async function connect(user: string, ws: WebSocket) {
  if (!sockets.has(user)) sockets.set(user, new Set());
  const set = sockets.get(user)!;
  if (set.size >= 4) set.values().next().value?.close(4000, 'Too many tabs');
  set.add(ws);
  ws.on('message', (raw) => {
    if (limited(`ws:${user}`, 600, 10000)) return;
    let m: any;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (m && typeof m === 'object') Promise.resolve(handle(user, ws, m)).catch((e) => console.error(e));
  });
  ws.on('close', () => {
    set.delete(ws);
    if (set.size) return;
    sockets.delete(user);
    for (const inv of invites.values()) if (inv.from === user) dropInvite(inv, 'cancelled');
    const room = rooms.get(user);
    if (room?.match) {
      // Keep the game frozen so they can come back.
      room.match.pause();
      room.players.forEach((p) => p !== user && send(p, { t: 'paused', seconds: RECONNECT_SECONDS }));
      clearTimeout(room.drop);
      room.drop = setTimeout(() => abandon(room, user, 'Your partner did not reconnect').catch(console.error), RECONNECT_SECONDS * 1000);
    }
    announce(user).catch(console.error);
  });

  const room = rooms.get(user);
  if (room?.match) {
    const seat = room.players.indexOf(user) as Seat;
    send(user, intro(room, seat));
    if (room.players.every((p) => !p || sockets.has(p))) {
      clearTimeout(room.drop);
      room.match.resume();
      room.players.forEach((p) => send(p, { t: 'resumed' }));
    } else send(user, { t: 'paused', seconds: RECONNECT_SECONDS });
    send(user, room.match.snapshot(seat));
  } else {
    send(user, { t: 'idle' });
    await restore(user);
  }
  await announce(user);
  for (const inv of invites.values()) if (inv.to === user) send(user, inviteView(inv, await publicProfile(inv.from)));
}

/** Spell Duel survives a server restart: its state is saved after every turn. */
async function restore(user: string) {
  const [s] = await q(`SELECT * FROM duo.game_sessions WHERE status='active' AND game_type='spell' AND current_state IS NOT NULL
     AND (player_one=$1 OR player_two=$1) AND updated_at > now() - interval '1 day' ORDER BY updated_at DESC LIMIT 1`, [user]);
  if (!s) return;
  const other = s.player_one === user ? s.player_two : s.player_one;
  if (other && (!sockets.has(other) || (await partnerOf(user)) !== other)) return;
  await startMatch('spell', s.player_one, s.player_two, { robot: !s.player_two, difficulty: s.difficulty ?? 'medium', saved: s.current_state }, s.id);
}

export async function pairChanged(ids: string[], ended: boolean) {
  if (ended) {
    for (const inv of invites.values()) if (ids.includes(inv.from) || ids.includes(inv.to)) dropInvite(inv, 'cancelled');
    for (const id of ids) {
      const room = rooms.get(id);
      if (room?.match && !room.opt.robot) await abandon(room, id, 'You are no longer paired');
    }
  }
  for (const id of ids) { send(id, { t: 'refresh' }); await announce(id); }
}
