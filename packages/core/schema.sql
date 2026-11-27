CREATE TABLE IF NOT EXISTS github_links (
  installation_id bigint PRIMARY KEY,
  owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  account text NOT NULL,
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS install_nonces (
  state text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS routines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  installation_id bigint NOT NULL REFERENCES github_links(installation_id) ON DELETE CASCADE,
  repo_id bigint NOT NULL,
  repo text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  ask boolean NOT NULL DEFAULT true,
  UNIQUE(installation_id, repo_id)
);
CREATE TABLE IF NOT EXISTS runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  routine_id uuid NOT NULL REFERENCES routines(id),
  pr integer NOT NULL,
  sha text NOT NULL,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','waiting','posting','completed','stopping','stopped','superseded','declined','failed','uncertain')),
  ask boolean NOT NULL,
  proposed text,
  result_url text,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(routine_id,pr,sha)
);
CREATE INDEX IF NOT EXISTS runs_by_owner ON runs(owner_id, created_at DESC, id DESC);
CREATE TABLE IF NOT EXISTS run_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id uuid NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  message text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS events_by_run ON run_events(run_id,id);
CREATE TABLE IF NOT EXISTS devices (
  token text PRIMARY KEY, owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  session_id text NOT NULL REFERENCES session(id) ON DELETE CASCADE
);
ALTER TABLE install_nonces ADD COLUMN IF NOT EXISTS installation_id bigint;
