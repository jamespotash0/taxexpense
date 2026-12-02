-- Tally: per-user signup attribution (DEC-126). Supersedes DEC-084's aggregate-only choice for
-- signups: the founder wants to see who signed up from where (e.g. Product Hunt), and who tried.
--
-- signup_intents: one row per /start submission (a real US number only, checked server-side) with
-- the browser's first-touch channel. Holds a phone number, so service-role only (RLS default-deny),
-- same posture as users. users.signup_source: copied from the newest intent when that number's
-- first text creates the account. NULL = texted us directly without the form.
--
-- Run in the Supabase SQL editor. Idempotent. Column first: the app only writes signup_source
-- when an intent exists, so the column must exist whenever the table does.

ALTER TABLE users ADD COLUMN IF NOT EXISTS signup_source VARCHAR(60);

CREATE TABLE IF NOT EXISTS signup_intents (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  phone_number VARCHAR(20) NOT NULL,   -- E.164, validated US
  source       VARCHAR(60) NOT NULL    -- 'producthunt', 'google.com', ... or 'direct'
);

CREATE INDEX IF NOT EXISTS idx_signup_intents_phone ON signup_intents(phone_number, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_signup_intents_created_at ON signup_intents(created_at);

ALTER TABLE signup_intents ENABLE ROW LEVEL SECURITY; -- default-deny; written via service role only

-- Signups by channel:
--   SELECT coalesce(signup_source, 'texted directly') AS channel, count(*) FROM users GROUP BY 1;
-- Tried on /start but never texted:
--   SELECT i.source, i.created_at FROM signup_intents i
--   LEFT JOIN users u ON u.phone_number = i.phone_number WHERE u.id IS NULL ORDER BY i.created_at DESC;
