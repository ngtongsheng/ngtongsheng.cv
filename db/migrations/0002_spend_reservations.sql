-- One row per unsettled reservation, so a reservation left behind by a crashed instance can be found by age and
-- counted as spent, and a late settlement cannot release money twice.
CREATE TABLE spend_reservation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day date NOT NULL REFERENCES daily_spend (day),
  reserved_usd numeric(12, 6) NOT NULL CHECK (reserved_usd >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX spend_reservation_created_at_idx ON spend_reservation (created_at);

-- Messages since the last bot check, so a fresh check can be required every 10 messages.
ALTER TABLE conversation
  ADD COLUMN messages_since_check integer NOT NULL DEFAULT 0 CHECK (messages_since_check >= 0);

GRANT SELECT, INSERT, UPDATE, DELETE ON spend_reservation TO app_runtime;
