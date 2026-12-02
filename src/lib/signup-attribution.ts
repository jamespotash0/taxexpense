// Per-user signup attribution (DEC-126, supersedes DEC-084's aggregate-only choice for signups).
// The /start form records the typed number + the browser's first-touch source in signup_intents;
// when that number's first text creates the account, the source is copied to users.signup_source.
// Intents that never become a user = people who tried and stopped (the 2026-12-01 blind spot).
// Best-effort everywhere: attribution must never block an opt-in or a signup. Phones never logged.
import { getSupabaseAdmin } from './supabase';
import { log } from './log';

/** Lowercased, trimmed, capped channel name; 'direct' when the visitor came with no source. Pure. */
export function cleanSource(source: string | null | undefined): string {
  const s = (source ?? '').trim().toLowerCase().replace(/^www\./, '').slice(0, 60);
  return s || 'direct';
}

export async function recordSignupIntent(phone: string, source: string | null | undefined): Promise<void> {
  try {
    const { error } = await getSupabaseAdmin().from('signup_intents').insert({ phone_number: phone, source: cleanSource(source) });
    if (error) throw error;
  } catch {
    log.warn('signup_intent_record_failed', {}); // e.g. migration 0040 not run yet
  }
}

/** The newest recorded source for this number, or null (texted without the form, or no table yet). */
export async function signupSourceFor(phone: string): Promise<string | null> {
  try {
    const { data, error } = await getSupabaseAdmin()
      .from('signup_intents')
      .select('source')
      .eq('phone_number', phone)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return (data?.source as string | undefined) ?? null;
  } catch {
    return null;
  }
}
