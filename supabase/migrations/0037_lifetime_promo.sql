-- Tally: lifetime-free promo for early Product Hunt users (DEC-112).
--
-- A user texts the promo code; claim_lifetime_promo() marks their org active with no period end
-- (computeEntitlement treats that as entitled forever) and stamps lifetime_promo_at. The cap is
-- enforced HERE, under an advisory lock, so two people texting at the same moment can't both be
-- spot #11. Bypasses Stripe entirely (Stripe isn't live yet).
--
-- Idempotent. Run after 0036_more_schedule_c_categories.sql.

ALTER TABLE organizations ADD COLUMN IF NOT EXISTS lifetime_promo_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION claim_lifetime_promo(p_org UUID, p_cap INT)
RETURNS TEXT
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('lifetime_promo'));
  IF EXISTS (SELECT 1 FROM organizations WHERE id = p_org AND lifetime_promo_at IS NOT NULL) THEN
    RETURN 'already';
  END IF;
  IF (SELECT count(*) FROM organizations WHERE lifetime_promo_at IS NOT NULL) >= p_cap THEN
    RETURN 'full';
  END IF;
  -- Agency-managed orgs get coverage from their agency, not their own status.
  UPDATE organizations
  SET lifetime_promo_at = NOW(), subscription_status = 'active', current_period_end = NULL
  WHERE id = p_org AND agency_id IS NULL;
  IF NOT FOUND THEN
    RETURN 'ineligible';
  END IF;
  RETURN 'granted';
END $$;

-- Service role only, like every other table/function (DEC-001).
REVOKE ALL ON FUNCTION claim_lifetime_promo(UUID, INT) FROM PUBLIC, anon, authenticated;
