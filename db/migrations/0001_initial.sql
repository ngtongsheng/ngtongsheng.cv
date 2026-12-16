CREATE TABLE company_page (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_slug text NOT NULL,
  role_slug text NOT NULL,
  code text NOT NULL,
  company_name text NOT NULL,
  role_title text NOT NULL,
  job_description text NOT NULL,
  company_context text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_slug, role_slug)
);

CREATE TABLE conversation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_key text NOT NULL,
  company_page_id uuid REFERENCES company_page (id) ON DELETE SET NULL,
  message_count integer NOT NULL DEFAULT 0 CHECK (message_count >= 0),
  answering_since timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE message (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversation (id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  blocked_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE usage_counter (
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);

CREATE TABLE daily_spend (
  day date PRIMARY KEY,
  reserved_usd numeric(12, 6) NOT NULL DEFAULT 0,
  spent_usd numeric(12, 6) NOT NULL DEFAULT 0
);

-- Retention scans conversations by age; limits and history read by visitor and conversation.
CREATE INDEX conversation_created_at_idx ON conversation (created_at);
CREATE INDEX conversation_visitor_key_idx ON conversation (visitor_key);
CREATE INDEX conversation_company_page_id_idx ON conversation (company_page_id);
CREATE INDEX message_conversation_id_created_at_idx ON message (conversation_id, created_at);
CREATE INDEX usage_counter_window_start_idx ON usage_counter (window_start);

-- The runtime role gets data access only. The owner sets its password out of band
-- (ALTER ROLE app_runtime PASSWORD ...) so no secret lives in a migration.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_runtime') THEN
    CREATE ROLE app_runtime LOGIN;
  END IF;
END
$$;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON company_page, conversation, message, usage_counter, daily_spend
  TO app_runtime;
