// Tax-deadline reminder texts (DEC-024, DEC-121). Runs inside the daily receipt-reminders cron
// (Hobby plan = 2 crons). Information + a link only; respects STOP. The 1099 reminder only goes to
// orgs that logged contract labor last calendar year.

import { getSupabaseAdmin } from './supabase';
import { sendSms } from './twilio';
import { PUBLIC_ENV } from './env';
import { log, maskPhone } from './log';
import { remindersDueOn, reminderText, taxGroup } from './tax-deadlines';

export async function sendTaxDeadlineReminders(now: Date): Promise<{ sent: number }> {
  if (remindersDueOn(now).length === 0) return { sent: 0 }; // most days: no query at all

  const admin = getSupabaseAdmin();
  const { data: users, error } = await admin
    .from('users')
    .select('id, phone_number, entity_type, organization_id')
    .eq('onboarding_completed', true)
    .is('sms_opted_out_at', null);
  if (error) throw error;

  const lastYear = now.getUTCFullYear() - 1;
  const { data: paid, error: paidErr } = await admin
    .from('receipts')
    .select('organization_id')
    .eq('category', 'contract_labor')
    .gte('transaction_date', `${lastYear}-01-01`)
    .lte('transaction_date', `${lastYear}-12-31`);
  if (paidErr) throw paidErr;
  const paidContractors = new Set((paid ?? []).map((r) => String(r.organization_id)));

  const base = PUBLIC_ENV.appUrl || 'https://tallywhy.com';
  let sent = 0;
  for (const u of (users ?? []) as { id: string; phone_number: string; entity_type: string | null; organization_id: string }[]) {
    const group = taxGroup(u.entity_type);
    for (const due of remindersDueOn(now, [7, 1], group)) {
      // Drop the 1099 line for orgs with no contractor payments; skip the date if nothing's left.
      const keep = due.topics.includes('1099') && !paidContractors.has(String(u.organization_id))
        ? { ...due, labels: due.labels.filter((l) => !l.startsWith('1099')), topics: due.topics.filter((t) => t !== '1099') }
        : due;
      if (!keep.labels.length) continue;
      try {
        await sendSms(u.phone_number, reminderText(keep, group, base));
        sent++;
      } catch (err) {
        log.warn('tax_reminder_send_failed', { phone: maskPhone(u.phone_number), message: err instanceof Error ? err.message : 'unknown' });
      }
    }
  }
  log.info('tax_deadline_reminders', { recipients: users?.length ?? 0, sent });
  return { sent };
}
