-- Tally: pin search_path on our functions (Supabase linter "Function Search Path Mutable").
-- An unpinned search_path lets a caller's session settings change which objects a function
-- resolves. set_updated_at only calls NOW() (pg_catalog), so it gets an empty path;
-- claim_lifetime_promo references organizations unqualified, so it gets public.
--
-- Run in the Supabase SQL editor. Idempotent. Run after 0040_signup_attribution.sql.

ALTER FUNCTION public.set_updated_at() SET search_path = '';
ALTER FUNCTION public.claim_lifetime_promo(UUID, INT) SET search_path = pg_catalog, public;
