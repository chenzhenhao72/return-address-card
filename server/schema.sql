CREATE TABLE IF NOT EXISTS cards (
  id uuid PRIMARY KEY,
  code_digest bytea UNIQUE NOT NULL,
  session_digest bytea UNIQUE,
  duration_minutes integer NOT NULL CHECK (duration_minutes BETWEEN 1 AND 5256000),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  activated_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  CHECK ((activated_at IS NULL) = (expires_at IS NULL)),
  CHECK ((activated_at IS NULL) = (session_digest IS NULL)),
  CHECK (expires_at > activated_at)
);
CREATE TABLE IF NOT EXISTS admin_sessions (
  digest bytea PRIMARY KEY,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS site_copy (
  id integer PRIMARY KEY CHECK (id=1),
  title text NOT NULL,
  hint text NOT NULL
);
INSERT INTO site_copy VALUES (1,'退件地址卡','粘贴收件信息，核对后生成一张可保存、可分享的地址卡。') ON CONFLICT DO NOTHING;

-- Pre-existing cards keep their digest and all validity/session fields.
ALTER TABLE cards ADD COLUMN IF NOT EXISTS code_encrypted bytea;

-- One immutable receipt per submission. Keep the original order, never duplicate plaintext.
CREATE TABLE IF NOT EXISTS card_batches (
  request_id uuid PRIMARY KEY,
  minutes integer NOT NULL,
  card_ids uuid[] NOT NULL CHECK (cardinality(card_ids) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
