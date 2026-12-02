// User + organization lookup/creation (TSNAP-016).
// V1 is 1:1 user:org. Users are created on first inbound SMS (SMS-first, DEC-006).
// All access via service-role admin client (users/orgs are not orgTable-scoped on
// creation since we don't yet know the org).

import { signupSourceFor } from './signup-attribution';
import { getSupabaseAdmin } from './supabase';
import { log } from './log';
import { maskPhone } from './log';
import { MAX_CO_OWNERS, TRIAL_DAYS } from './pricing';
import type { BusinessProfile } from './businessProfile';
import { isLinq } from './env';
import { addLinqContact } from './linq';

export interface AppUser {
  id: string;
  organization_id: string;
  phone_number: string;
  full_name: string | null;
  agent_name: string | null; // what they call the assistant; null = "Penny" (DEC-086)
  email: string | null; // collected at the dashboard, not over SMS (DEC-014)
  business_type: string | null;
  entity_type: 'sole_prop' | 'smllc' | 's_corp' | 'c_corp' | 'unknown' | null;
  // Profession-aware categorization prior derived once from business_type (Spec 09, Piece 1).
  // Null until generated at first expense; categorization falls back to the bare business_type line.
  business_profile: BusinessProfile | null;
  default_payment_account: 'business' | 'personal' | 'unknown' | null;
  work_location: 'home' | 'office' | 'both' | 'unknown' | null; // home-office relevance (§280A)
  drives_for_work: boolean | null; // vehicle/mileage relevance (§274(d))
  setup_checkin_at?: string | null; // open "we've made some changes" check-in (setup-checkin.ts)
  accountant_email: string | null;
  onboarding_completed: boolean;
  onboarding_step: number;
  sms_consent_at: string | null;
  sms_opted_out_at: string | null;
  linq_card_shared_at?: string | null; // Penny's contact card dropped into their chat (DEC-087)
  // Co-owner invite not yet accepted (migration 0035): 'invited' → asked YES/NO → NULL.
  join_status?: 'invited' | 'asked' | null;
  created_at?: string;
}

/** Look up a user by E.164 phone. Returns null if not found. */
export async function getUserByPhone(phoneE164: string): Promise<AppUser | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('*')
    .eq('phone_number', phoneE164)
    .maybeSingle();
  if (error) throw error;
  return (data as AppUser | null) ?? null;
}

/** A new organization on a fresh trial. TRIAL_DAYS is the single source of truth, shared with
 *  the landing/pricing copy so they can never drift. */
async function createTrialOrg(): Promise<{ id: string }> {
  const trialEndsAt = new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .insert({ subscription_tier: 'free', subscription_status: 'trialing', trial_ends_at: trialEndsAt })
    .select('id')
    .single();
  if (error) throw error;
  return data as { id: string };
}

/** Beta cap: at most this many people (users rows, co-owners included) on Tally right now. */
export const MAX_USERS = 15;

/**
 * Get an existing user by phone, or create the user + their organization (1:1).
 * Returns the user and whether it was newly created, or null when the beta is full (MAX_USERS).
 * TCPA: first inbound SMS is the opt-in signal — we stamp sms_consent_at on create.
 */
export async function getOrCreateUserByPhone(
  phoneE164: string,
): Promise<{ user: AppUser; isNew: boolean } | null> {
  const existing = await getUserByPhone(phoneE164);
  if (existing) {
    // An invited co-owner row (inviteToOrg) carries no SMS consent yet — they were added by the
    // org owner but haven't texted. Their first inbound IS the TCPA opt-in, so stamp it now if
    // it's missing.
    if (!existing.sms_consent_at) {
      const sms_consent_at = new Date().toISOString();
      await updateUser(existing.id, { sms_consent_at });
      return { user: { ...existing, sms_consent_at }, isNew: false };
    }
    return { user: existing, isNew: false };
  }

  const admin = getSupabaseAdmin();

  // ponytail: count-then-insert, two simultaneous signups can land #16. Fine at this scale; move into
  // an advisory-locked SQL function (like claim_lifetime_promo) if that ever matters.
  const { count, error: countErr } = await admin.from('users').select('id', { count: 'exact', head: true });
  if (countErr) throw countErr;
  if ((count ?? 0) >= MAX_USERS) {
    log.info('signup_capped', { phone: maskPhone(phoneE164) });
    return null;
  }

  // 1. Create the organization with a fresh trial (DEC-021 hybrid paywall). In parallel, look up
  // where this number came from if it used the /start form (DEC-126; null = texted us directly).
  const [org, signupSource] = await Promise.all([createTrialOrg(), signupSourceFor(phoneE164)]);

  // 2. Create the user in that org. First inbound SMS = TCPA consent timestamp.
  const { data: user, error: userErr } = await admin
    .from('users')
    .insert({
      organization_id: org.id,
      phone_number: phoneE164,
      onboarding_completed: false,
      onboarding_step: 0,
      sms_consent_at: new Date().toISOString(),
      // Only set when an intent exists, which means migration 0040 (and this column) is in place.
      ...(signupSource ? { signup_source: signupSource } : {}),
    })
    .select('*')
    .single();
  if (userErr) throw userErr;

  // 3. Backfill org owner + an owner role (best-effort; non-fatal).
  // Independent writes: run together so a first text pays one round trip here, not two.
  await Promise.all([
    admin.from('organizations').update({ owner_user_id: user.id }).eq('id', org.id),
    admin.from('user_roles').insert({ user_id: user.id, organization_id: org.id, role: 'owner' }),
  ]);

  log.info('user_created', { org: org.id, phone: maskPhone(phoneE164) });
  return { user: user as AppUser, isNew: true };
}

// ── Co-owner / multi-user (DEC-045) ────────────────────────────────────────────────
// V1 supports inviting a co-owner (e.g. a spouse) to ONE org so both capture into the
// same books on the org's single subscription. Team/seat billing is deferred (V2).

export interface OrgMember {
  id: string;
  phone_number: string;
  full_name: string | null;
  role: 'owner' | 'editor';
  status: 'active' | 'pending'; // pending = invited but hasn't texted in yet (no SMS consent)
}

/** The org's owner user id (the one billing/invite authority). */
export async function getOrgOwnerId(orgId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select('owner_user_id')
    .eq('id', orgId)
    .maybeSingle();
  if (error) throw error;
  return (data?.owner_user_id as string | undefined) ?? null;
}

/** The org owner's id + display name (for a join-aware greeting to invited co-owners). */
export async function getOrgOwner(orgId: string): Promise<{ id: string; full_name: string | null } | null> {
  const ownerId = await getOrgOwnerId(orgId);
  if (!ownerId) return null;
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('full_name')
    .eq('id', ownerId)
    .maybeSingle();
  if (error) throw error;
  return { id: ownerId, full_name: (data?.full_name as string | null) ?? null };
}

/** The org owner's phone + name + opt-out flag (for transactional notices like the subscribe
 *  welcome, DEC-059). Returns null if there's no owner. */
export async function getOrgOwnerContact(
  orgId: string,
): Promise<{ phone_number: string; full_name: string | null; optedOut: boolean } | null> {
  const ownerId = await getOrgOwnerId(orgId);
  if (!ownerId) return null;
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('phone_number, full_name, sms_opted_out_at')
    .eq('id', ownerId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    phone_number: data.phone_number as string,
    full_name: (data.full_name as string | null) ?? null,
    optedOut: !!data.sms_opted_out_at,
  };
}

/** Everyone who belongs to an org (owner + invited co-owners), for the settings screen. */
export async function getOrgMembers(orgId: string): Promise<OrgMember[]> {
  const ownerId = await getOrgOwnerId(orgId);
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, phone_number, full_name, sms_consent_at, onboarding_completed')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map((u) => ({
    id: u.id as string,
    phone_number: u.phone_number as string,
    full_name: (u.full_name as string | null) ?? null,
    role: u.id === ownerId ? 'owner' : 'editor',
    status: u.sms_consent_at || u.onboarding_completed ? 'active' : 'pending',
  }));
}

export type InviteResult = { ok: true } | { ok: false; reason: 'already_member' | 'has_other_account' | 'seat_limit' };

/**
 * Invite a co-owner to an EXISTING org by phone (DEC-045). Unlike getOrCreateUserByPhone
 * (which spins up a fresh org), this attaches the new user to the inviter's org and copies the
 * org's business context so the joiner only has to give their NAME on first text —
 * categorization then uses the same entity/payment defaults.
 *
 * Net-new phones only: because phone_number is globally unique, a number that already belongs
 * to ANY org is refused. Re-homing an existing account (with its receipts/subscription) is an
 * account-merge — explicitly out of scope for V1.
 *
 * TCPA: sms_consent_at is left null; the joiner's first inbound text is their opt-in (stamped
 * by getOrCreateUserByPhone, which finds this pre-seeded row instead of creating a new org).
 */
export async function inviteToOrg(
  orgId: string,
  phoneE164: string,
  inviterProfile: Pick<AppUser, 'business_type' | 'entity_type' | 'default_payment_account'>,
): Promise<InviteResult> {
  const existing = await getUserByPhone(phoneE164);
  if (existing) {
    return existing.organization_id === orgId
      ? { ok: false, reason: 'already_member' }
      : { ok: false, reason: 'has_other_account' };
  }

  const admin = getSupabaseAdmin();

  // Seat cap (DEC-047): owner + MAX_CO_OWNERS. Co-owners are included on the one subscription,
  // so cap headcount to keep a team from riding a single plan; per-seat billing is V2.
  const { count, error: countErr } = await admin
    .from('users')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', orgId);
  if (countErr) throw countErr;
  if ((count ?? 0) >= 1 + MAX_CO_OWNERS) return { ok: false, reason: 'seat_limit' };

  const { data: user, error } = await admin
    .from('users')
    .insert({
      organization_id: orgId,
      phone_number: phoneE164,
      business_type: inviterProfile.business_type,
      entity_type: inviterProfile.entity_type,
      default_payment_account: inviterProfile.default_payment_account,
      onboarding_completed: false,
      onboarding_step: 0,
      // Their texts don't reach these books until they accept (resolveJoinConsent).
      join_status: 'invited',
      // sms_consent_at intentionally omitted — first inbound is the TCPA opt-in.
    })
    .select('id')
    .single();
  if (error) throw error;

  await admin.from('user_roles').insert({ user_id: user.id, organization_id: orgId, role: 'editor' });
  log.info('user_invited', { org: orgId, phone: maskPhone(phoneE164) });
  // Linq's shared line drops texts from numbers not on its contact list (DEC-089); the invitee
  // joins by texting us, so register them now.
  if (isLinq()) await addLinqContact(phoneE164);
  return { ok: true };
}

/** A user's beta spot: how many people signed up up to and including them (counts like MAX_USERS). */
export async function getBetaSpot(user: AppUser): Promise<number | null> {
  if (!user.created_at) return null;
  const { count, error } = await getSupabaseAdmin()
    .from('users')
    .select('id', { count: 'exact', head: true })
    .lte('created_at', user.created_at);
  if (error) return null; // cosmetic: fall back to the generic beta line
  return count ?? null;
}

/** Patch arbitrary user fields (onboarding answers, settings). */
/** Pure: a reply to "join X's Tally?" → yes / no / unclear. */
export function joinAnswer(text: string): 'yes' | 'no' | null {
  const t = text.trim().toLowerCase().replace(/[.!\s]+$/, '');
  if (/^(y|yes|yep|yeah|yup|join|ok|okay|sure)$/.test(t)) return 'yes';
  if (/^(n|no|nope|nah|my own|own)$/.test(t)) return 'no';
  return null;
}

/**
 * Invite consent (audit 2026-11-26). An owner can pre-seed any unregistered phone into their org,
 * so the invitee must accept before anything they text lands in (and is visible to) those books.
 * Returns a reply to send (and stop), or null with the updated user to continue normally:
 * YES → joined; NO → moved to a fresh org of their own and onboarded like any new user.
 */
export async function resolveJoinConsent(user: AppUser, text: string): Promise<{ reply: string | null; user: AppUser }> {
  const owner = await getOrgOwner(user.organization_id);
  const who = owner?.full_name ? firstWord(owner.full_name) : 'Someone';
  const ask = `${who} added you to share their Tally expense records. Reply YES to join them, or NO to start your own account.`;

  if (user.join_status === 'invited') {
    await updateUser(user.id, { join_status: 'asked' });
    return { reply: `Hi! ${ask}`, user: { ...user, join_status: 'asked' } };
  }

  const answer = joinAnswer(text);
  if (!answer) return { reply: ask, user };
  if (answer === 'yes') {
    await updateUser(user.id, { join_status: null });
    log.info('invite_accepted', { org: user.organization_id, user: user.id });
    return { reply: null, user: { ...user, join_status: null } };
  }

  // NO: detach into their own org, dropping the business fields copied from the inviter.
  const admin = getSupabaseAdmin();
  const org = await createTrialOrg();
  const reset = {
    organization_id: org.id,
    join_status: null,
    business_type: null,
    entity_type: null,
    default_payment_account: null,
    onboarding_step: 0,
  } as const;
  const results = await Promise.all([
    admin.from('users').update(reset).eq('id', user.id),
    admin.from('organizations').update({ owner_user_id: user.id }).eq('id', org.id),
    admin.from('user_roles').update({ organization_id: org.id, role: 'owner' }).eq('user_id', user.id),
  ]);
  for (const r of results) if (r.error) throw r.error;
  log.info('invite_declined', { from_org: user.organization_id, user: user.id });
  return { reply: null, user: { ...user, ...reset } };
}

function firstWord(name: string): string {
  return name.trim().split(/\s+/)[0];
}

export async function updateUser(userId: string, patch: Partial<AppUser>): Promise<void> {
  const { error } = await getSupabaseAdmin().from('users').update(patch).eq('id', userId);
  if (error) throw error;
}

/** Read an org's business name (org-level, not a user field). Null if unset. */
export async function getOrganizationName(orgId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select('name')
    .eq('id', orgId)
    .maybeSingle();
  if (error) throw error;
  return (data?.name as string | null) ?? null;
}

/** Set an org's business name (captured at onboarding for entity-having users, or at Settings). */
export async function updateOrganizationName(orgId: string, name: string | null): Promise<void> {
  const { error } = await getSupabaseAdmin().from('organizations').update({ name }).eq('id', orgId);
  if (error) throw error;
}

/** Bump last_active_at on each inbound message. */
export async function touchLastActive(userId: string): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('users')
    .update({ last_active_at: new Date().toISOString() })
    .eq('id', userId);
  if (error) log.warn('touch_last_active_failed', { user: userId });
}
