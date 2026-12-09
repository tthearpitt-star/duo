import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
// Hosted databases reached over the public internet need TLS (sslmode=require in the URL).
export const pool = new pg.Pool({ connectionString: url, max: 8 });
export const q = async <T extends pg.QueryResultRow = any>(text: string, params: unknown[] = []) => (await pool.query<T>(text, params)).rows;

export async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

// Idempotent migration, run at every boot. Everything sits in its own schema so the
// app can never collide with other tables in the same database.
const MIGRATION = `
CREATE SCHEMA IF NOT EXISTS duo;
CREATE TABLE IF NOT EXISTS duo.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  recovery_hash text NOT NULL,
  username text NOT NULL,
  avatar text NOT NULL DEFAULT 'boy',
  kart_color text NOT NULL DEFAULT '#ff5d8f',
  kart_style text NOT NULL DEFAULT 'classic',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS duo.auth_sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES duo.profiles(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS duo.pair_codes (
  code text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES duo.profiles(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS duo.partner_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_one uuid NOT NULL REFERENCES duo.profiles(id) ON DELETE CASCADE,
  user_two uuid NOT NULL REFERENCES duo.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','ended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (user_one <> user_two)
);
CREATE UNIQUE INDEX IF NOT EXISTS conn_one ON duo.partner_connections(user_one) WHERE status='active';
CREATE UNIQUE INDEX IF NOT EXISTS conn_two ON duo.partner_connections(user_two) WHERE status='active';
CREATE TABLE IF NOT EXISTS duo.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES duo.profiles(id) ON DELETE CASCADE,
  receiver_id uuid NOT NULL REFERENCES duo.profiles(id) ON DELETE CASCADE,
  game_type text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS inv_receiver ON duo.invitations(receiver_id, status);
CREATE TABLE IF NOT EXISTS duo.game_sessions (
  id uuid PRIMARY KEY,
  player_one uuid NOT NULL REFERENCES duo.profiles(id) ON DELETE CASCADE,
  player_two uuid REFERENCES duo.profiles(id) ON DELETE CASCADE,
  game_type text NOT NULL,
  difficulty text,
  status text NOT NULL DEFAULT 'active',
  current_state jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS gs_players ON duo.game_sessions(player_one, player_two, status);
CREATE TABLE IF NOT EXISTS duo.match_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid UNIQUE NOT NULL REFERENCES duo.game_sessions(id) ON DELETE CASCADE,
  winner_id uuid REFERENCES duo.profiles(id) ON DELETE SET NULL,
  is_draw boolean NOT NULL DEFAULT false,
  player_one_score int NOT NULL,
  player_two_score int NOT NULL,
  completed_at timestamptz NOT NULL DEFAULT now()
);
`;
export const migrate = () => pool.query(MIGRATION);
