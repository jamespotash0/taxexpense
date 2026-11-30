// GET /api/cron/tax-deadlines: manual trigger for the tax-deadline reminders (DEC-024, DEC-121).
// The scheduled run piggybacks on /api/cron/receipt-reminders (Hobby plan = 2 crons).
// Secured by CRON_SECRET.
import { NextResponse } from 'next/server';
import { requireCron } from '@/lib/api';
import { sendTaxDeadlineReminders } from '@/lib/tax-reminders';

export const maxDuration = 60;

export async function GET(req: Request): Promise<NextResponse> {
  const denied = requireCron(req);
  if (denied) return denied;
  return NextResponse.json({ ok: true, ...(await sendTaxDeadlineReminders(new Date())) });
}
