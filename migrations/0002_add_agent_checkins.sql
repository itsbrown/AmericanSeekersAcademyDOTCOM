-- Additive, idempotent migration for the DEV-only WebMCP agent check-in POC.
-- Apply with psql against the DEV database only. Never use db:push.

CREATE TABLE IF NOT EXISTS agent_checkins (
  id serial PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  registration_mode text NOT NULL CHECK (registration_mode IN ('imperative', 'declarative')),
  api_surface text CHECK (api_surface IN ('document', 'tool_manager', 'navigator')),
  purpose text,
  user_goal text,
  questions text[],
  child_age_band text,
  campus_interest text,
  preferred_content text,
  agent_product text,
  agent_product_version text,
  model_name text,
  model_version text,
  page_path text,
  referrer_host text,
  ua_family text,
  accept_language text,
  signature_agent_present boolean NOT NULL DEFAULT false,
  recommended_path text,
  human_handoff boolean NOT NULL DEFAULT false,
  pii_scrubbed boolean NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_agent_checkins_created ON agent_checkins (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_checkins_purpose ON agent_checkins (purpose, created_at DESC);

COMMENT ON TABLE agent_checkins IS 'DEV WebMCP agent check-in records. Optional, self-reported, PII-scrubbed. Retain no more than 180 days.';
COMMENT ON COLUMN agent_checkins.questions IS 'Optional scrubbed high-level questions as a text array. Never store names, contact details, or child details.';
COMMENT ON COLUMN agent_checkins.user_goal IS 'Optional scrubbed high-level goal. Never store names, contact details, or child details.';
