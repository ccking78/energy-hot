CREATE TABLE IF NOT EXISTS energy_members (
 id bigserial PRIMARY KEY, username text UNIQUE NOT NULL, display_name text NOT NULL,
 password_hash text NOT NULL, enabled boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS energy_sessions (
 token_hash text PRIMARY KEY, member_id bigint NOT NULL REFERENCES energy_members(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE receipt_attempts ADD COLUMN IF NOT EXISTS energy_reserved_cny numeric(14,6);
CREATE INDEX IF NOT EXISTS energy_monthly_budget_idx ON receipt_attempts (started_at) WHERE energy_reserved_cny IS NOT NULL;
CREATE TABLE IF NOT EXISTS energy_item_data (
 article_id text PRIMARY KEY REFERENCES articles(id) ON DELETE CASCADE, input_revision integer NOT NULL,
 data jsonb NOT NULL, model text, reviewed_model text, updated_at timestamptz NOT NULL DEFAULT now()
);
