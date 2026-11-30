-- Tally: paying people vs paying yourself (DEC-119).
--
--   contract_labor  §162   Schedule C line 11: freelancers / contractors (1099)
--   wages           §162   line 26: the business's own employees (W-2)
--   owner_draw      none   NOT an expense: money the owner takes out. 0%, no IRC section, and
--                          left out of spending totals in code.
--
-- No new IRC summaries (§162 already exists). Run in the Supabase SQL editor. Idempotent.

INSERT INTO substantiation_rules
  (category, irc_section, substantiation_level, receipt_threshold_cents, always_receipt, required_context_fields, deduction_percentage, deduction_cap_cents)
VALUES
  ('contract_labor', '162', 'general', NULL, FALSE, ARRAY[]::TEXT[], 100, NULL),
  ('wages',          '162', 'general', NULL, FALSE, ARRAY[]::TEXT[], 100, NULL),
  ('owner_draw',     NULL,  'general', NULL, FALSE, ARRAY[]::TEXT[], 0,   NULL)
ON CONFLICT (category) DO UPDATE SET
  irc_section             = EXCLUDED.irc_section,
  substantiation_level    = EXCLUDED.substantiation_level,
  receipt_threshold_cents = EXCLUDED.receipt_threshold_cents,
  always_receipt          = EXCLUDED.always_receipt,
  required_context_fields = EXCLUDED.required_context_fields,
  deduction_percentage    = EXCLUDED.deduction_percentage,
  deduction_cap_cents     = EXCLUDED.deduction_cap_cents;
