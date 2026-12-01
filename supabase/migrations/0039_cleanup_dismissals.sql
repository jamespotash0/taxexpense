-- To do dismissals (DEC-125): the user can clear a To do item they know is wrong (the user has
-- final say, CLAUDE.md #6). Holds the cleanup check types dismissed for this receipt, e.g.
-- {'missing_context'}. Dismissing needs_receipt / missing_context also marks the receipt
-- documented, and recompute keeps honoring it.
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS dismissed_checks TEXT[] NOT NULL DEFAULT '{}';
