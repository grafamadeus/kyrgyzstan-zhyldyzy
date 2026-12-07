-- Store the Google account email with each vote (for audits / disputes).
-- Votes cast before this migration keep email = NULL.
ALTER TABLE vote ADD COLUMN IF NOT EXISTS email text;
