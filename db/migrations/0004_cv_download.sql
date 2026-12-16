-- Additive only. One row per CV that POST /api/cv prints: the plan is enough to rebuild its text from the bank.
-- Rows outlive their page and conversation; retention deletes them by age.
CREATE TABLE cv_download (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_page_id uuid REFERENCES company_page (id) ON DELETE SET NULL,
  conversation_id uuid REFERENCES conversation (id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('tailored', 'default')),
  reason text,
  summary text NOT NULL,
  line_ids text[] NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cv_download_default_has_reason CHECK ((kind = 'default') = (reason IS NOT NULL))
);

CREATE INDEX cv_download_company_page_id_created_at_idx ON cv_download (company_page_id, created_at);
CREATE INDEX cv_download_created_at_idx ON cv_download (created_at);

GRANT SELECT, INSERT, DELETE ON cv_download TO app_runtime;
