// POST /api/cleanup/dismiss { type, receipt_ids } — the user clears a To do item they know is
// wrong (DEC-125; the user has final say). Org-scoped. Dismissing needs_receipt / missing_context
// also marks the receipt documented; recomputeReceipt keeps honoring it.
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser, parseBody, serverError } from '@/lib/api';
import { getReceipt, updateReceipt } from '@/lib/receipts';
import { applyDismissals } from '@/lib/expense';

const Body = z.object({
  type: z.enum(['needs_receipt', 'missing_context', 'duplicate', 'mixed_account', 'gift_cap', 'vehicle_method', 'vague_memo']),
  receipt_ids: z.array(z.string().uuid()).min(1).max(20),
});

export async function POST(req: Request): Promise<NextResponse> {
  const user = await requireUser();
  if (user instanceof NextResponse) return user;
  const body = await parseBody(req, Body);
  if (body instanceof NextResponse) return body;

  try {
    for (const id of body.receipt_ids) {
      const r = await getReceipt(user.organization_id, id);
      if (!r) continue; // not this org's receipt: nothing to do
      const dismissed_checks = [...new Set([...(r.dismissed_checks ?? []), body.type])];
      const status = applyDismissals(
        { needs_receipt: r.needs_receipt, substantiation_complete: r.substantiation_complete, substantiation_missing_fields: r.substantiation_missing_fields ?? [] },
        dismissed_checks,
      );
      await updateReceipt(user.organization_id, id, { dismissed_checks, ...status });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError('cleanup_dismiss_failed', err, { user: user.id });
  }
}
