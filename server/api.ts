import express, { type Request, type Response, type NextFunction } from 'express';
import { AVATARS, KART_COLORS, KART_STYLES } from '../shared/config';
import { q, tx } from './db';
import { DAYS, checkSecret, code, createSession, hashSecret, limited, sha, tokenFrom, userFrom } from './auth';

export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
const fail = (status: number, message: string): never => { throw new HttpError(status, message); };
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const password = (v: unknown) => (typeof v === 'string' && v.length >= 8 && v.length <= 128 ? v : fail(400, 'Password needs at least 8 characters'));

export async function partnerOf(userId: string): Promise<string | null> {
  const [row] = await q(
    `SELECT CASE WHEN user_one=$1 THEN user_two ELSE user_one END AS partner
     FROM duo.partner_connections WHERE status='active' AND (user_one=$1 OR user_two=$1)`, [userId]);
  return row?.partner ?? null;
}
export const publicProfile = async (id: string) =>
  (await q('SELECT id, username, avatar, kart_color, kart_style FROM duo.profiles WHERE id=$1', [id]))[0] ?? null;

export function api(onPairChange: (ids: string[], ended: boolean) => void) {
  const r = express.Router();
  r.use(express.json({ limit: '4kb' }));
  // Cross-site requests cannot set this header without a CORS preflight, which we never approve.
  r.use((req, _res, next) => (req.method !== 'GET' && req.get('x-duo') !== '1' ? next(new HttpError(403, 'Bad request')) : next()));

  const cookie = (res: Response, req: Request, token: string, maxAge: number) =>
    res.cookie('duo', token, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge, path: '/' });
  const signIn = async (req: Request, res: Response, userId: string) => cookie(res, req, await createSession(userId), DAYS * 864e5);
  const auth = async (req: Request) => (await userFrom(req.headers.cookie)) ?? fail(401, 'Please log in');
  const guard = (req: Request, what: string, max = 10) => { if (limited(`${what}:${req.ip}`, max, 10 * 60e3)) fail(429, 'Too many tries. Wait a few minutes.'); };

  r.post('/register', async (req, res) => {
    guard(req, 'register');
    const email = str(req.body.email).toLowerCase();
    const username = str(req.body.username, 20);
    const pw = password(req.body.password);
    if (!/^\S+@\S+\.\S+$/.test(email)) fail(400, 'Enter a valid email');
    if (!username) fail(400, 'Pick a name');
    const avatar = AVATARS.includes(req.body.avatar) ? req.body.avatar : AVATARS[0];
    const recovery = `${code(4)}-${code(4)}-${code(4)}`;
    const [row] = await q(
      `INSERT INTO duo.profiles (email, password_hash, recovery_hash, username, avatar) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (email) DO NOTHING RETURNING id`,
      [email, await hashSecret(pw), await hashSecret(recovery), username, avatar]);
    if (!row) fail(409, 'That email already has an account');
    await signIn(req, res, row.id);
    res.json({ recovery });
  });

  r.post('/login', async (req, res) => {
    guard(req, 'login');
    const [row] = await q('SELECT id, password_hash FROM duo.profiles WHERE email=$1', [str(req.body.email).toLowerCase()]);
    if (!row || !(await checkSecret(String(req.body.password ?? ''), row.password_hash))) fail(401, 'Wrong email or password');
    await signIn(req, res, row.id);
    res.json({ ok: true });
  });

  r.post('/reset', async (req, res) => {
    guard(req, 'reset', 5);
    const pw = password(req.body.password);
    const [row] = await q('SELECT id, recovery_hash FROM duo.profiles WHERE email=$1', [str(req.body.email).toLowerCase()]);
    if (!row || !(await checkSecret(str(req.body.recovery).toUpperCase(), row.recovery_hash))) fail(401, 'Email or recovery code is wrong');
    const recovery = `${code(4)}-${code(4)}-${code(4)}`;
    await q('UPDATE duo.profiles SET password_hash=$1, recovery_hash=$2 WHERE id=$3', [await hashSecret(pw), await hashSecret(recovery), row.id]);
    await q('DELETE FROM duo.auth_sessions WHERE user_id=$1', [row.id]);
    await signIn(req, res, row.id);
    res.json({ recovery });
  });

  r.post('/logout', async (req, res) => {
    const token = tokenFrom(req.headers.cookie);
    if (token) await q('DELETE FROM duo.auth_sessions WHERE token_hash=$1', [sha(token)]);
    cookie(res, req, '', 0);
    res.json({ ok: true });
  });

  r.get('/me', async (req, res) => {
    const id = await auth(req);
    const partner = await partnerOf(id);
    res.json({ me: await publicProfile(id), partner: partner ? await publicProfile(partner) : null });
  });

  r.post('/profile', async (req, res) => {
    const id = await auth(req);
    const b = req.body;
    await q(
      `UPDATE duo.profiles SET username=COALESCE($2,username), avatar=COALESCE($3,avatar),
       kart_color=COALESCE($4,kart_color), kart_style=COALESCE($5,kart_style) WHERE id=$1`,
      [id, str(b.username, 20) || null, AVATARS.includes(b.avatar) ? b.avatar : null,
        KART_COLORS.includes(b.kart_color) ? b.kart_color : null, KART_STYLES.includes(b.kart_style) ? b.kart_style : null]);
    const partner = await partnerOf(id);
    onPairChange(partner ? [id, partner] : [id], false);
    res.json({ ok: true });
  });

  r.post('/pair/code', async (req, res) => {
    const id = await auth(req);
    if (await partnerOf(id)) fail(409, 'You are already paired');
    const c = code(8);
    await q('DELETE FROM duo.pair_codes WHERE user_id=$1', [id]);
    await q(`INSERT INTO duo.pair_codes VALUES ($1,$2, now() + interval '24 hours')`, [c, id]);
    res.json({ code: c });
  });

  r.post('/pair/join', async (req, res) => {
    const id = await auth(req);
    guard(req, 'pair');
    const c = str(req.body.code, 16).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const other = await tx(async (db) => {
      const found = (await db.query('SELECT user_id FROM duo.pair_codes WHERE code=$1 AND expires_at > now() FOR UPDATE', [c])).rows[0];
      if (!found) fail(404, 'That code is invalid or expired');
      const them: string = found.user_id;
      if (them === id) fail(400, 'That is your own code. Send it to your partner.');
      // Locking both profiles in a fixed order stops two simultaneous pairings.
      await db.query('SELECT id FROM duo.profiles WHERE id = ANY($1) ORDER BY id FOR UPDATE', [[id, them]]);
      const taken = await db.query(`SELECT 1 FROM duo.partner_connections WHERE status='active' AND (user_one = ANY($1) OR user_two = ANY($1))`, [[id, them]]);
      if (taken.rowCount) fail(409, 'One of you is already paired');
      await db.query('INSERT INTO duo.partner_connections (user_one, user_two) VALUES ($1,$2)', [them, id]);
      await db.query('DELETE FROM duo.pair_codes WHERE user_id = ANY($1)', [[id, them]]);
      return them;
    });
    onPairChange([id, other], false);
    res.json({ ok: true });
  });

  r.post('/pair/leave', async (req, res) => {
    const id = await auth(req);
    const [row] = await q('SELECT password_hash FROM duo.profiles WHERE id=$1', [id]);
    guard(req, 'unpair');
    if (!(await checkSecret(String(req.body.password ?? ''), row.password_hash))) fail(401, 'Wrong password');
    const partner = await partnerOf(id);
    if (partner) {
      await q(`UPDATE duo.partner_connections SET status='ended' WHERE status='active' AND (user_one=$1 OR user_two=$1)`, [id]);
      onPairChange([id, partner], true);
    }
    res.json({ ok: true });
  });

  r.get('/stats', async (req, res) => {
    const id = await auth(req);
    const partner = await partnerOf(id);
    // Only matches between the current pair, plus your own robot games.
    const rows = await q(
      `SELECT s.game_type, s.player_two, s.difficulty, m.winner_id, m.is_draw, s.player_one,
              m.player_one_score, m.player_two_score, m.completed_at
       FROM duo.match_results m JOIN duo.game_sessions s ON s.id = m.session_id
       WHERE (s.player_two IS NULL AND s.player_one = $1)
          OR (s.player_one = $1 AND s.player_two = $2) OR (s.player_one = $2 AND s.player_two = $1)
       ORDER BY m.completed_at DESC LIMIT 500`, [id, partner]);
    const duo = rows.filter((x) => x.player_two);
    const counts: Record<string, number> = {};
    rows.forEach((x) => (counts[x.game_type] = (counts[x.game_type] ?? 0) + 1));
    const wins = duo.filter((x) => x.winner_id === id).length;
    res.json({
      total: rows.length, together: duo.length, wins, partnerWins: duo.filter((x) => x.winner_id && x.winner_id === partner).length,
      draws: duo.filter((x) => x.is_draw).length,
      favourite: Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
      achievements: [
        { name: 'First date', hint: 'Play one game together', done: duo.length >= 1 },
        { name: 'All-rounders', hint: 'Play all four games together', done: new Set(duo.map((x) => x.game_type)).size === 4 },
        { name: 'Inseparable', hint: 'Play 25 games together', done: duo.length >= 25 },
        { name: 'Robot tamer', hint: 'Beat a hard robot', done: rows.some((x) => !x.player_two && x.difficulty === 'hard' && x.winner_id === id) },
      ],
      recent: rows.slice(0, 8).map((x) => ({
        game: x.game_type, robot: !x.player_two, at: x.completed_at,
        outcome: x.is_draw ? 'draw' : x.winner_id === id ? 'win' : 'loss',
        score: x.player_one === id ? [x.player_one_score, x.player_two_score] : [x.player_two_score, x.player_one_score],
      })),
    });
  });

  r.use((_req, _res, next) => next(new HttpError(404, 'Not found')));
  r.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (!(err instanceof HttpError)) console.error(err);
    res.status(err.status ?? 500).json({ error: err instanceof HttpError ? err.message : 'Something went wrong' });
  });
  return r;
}
