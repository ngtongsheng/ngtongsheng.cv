-- Additive only. Both columns stay null for pages without a logo; the type is set whenever the bytes are.
ALTER TABLE company_page
  ADD COLUMN logo bytea,
  ADD COLUMN logo_type text CHECK (logo_type IN ('image/png', 'image/webp')),
  ADD CONSTRAINT company_page_logo_pair CHECK ((logo IS NULL) = (logo_type IS NULL));
