// POST /api/hero-optin — landing-page "text me first" opt-in (hero A/B arm C).
// The visitor gives us their number and we send the first SMS (inverse of the usual
// "text Tally first" flow — a marketing opt-in, not auth). Sends via Twilio when the
// number is configured; otherwise simulates success so the beta works before go-live.
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseBody, jsonError, serverError } from '@/lib/api';
import { typedUsPhone } from '@/lib/phone-us';
import { recordSignupIntent } from '@/lib/signup-attribution';
import { sendSms } from '@/lib/twilio';
import { publicSmsNumber, isLinq } from '@/lib/env';
import { addLinqContact } from '@/lib/linq';
import { createRateLimiter, getClientIp, isOverQuota } from '@/lib/rate-limit';
import { log, maskPhone } from '@/lib/log';

// source: first-touch channel the browser remembered (TrafficSource), e.g. 'producthunt'.
const Body = z.object({ phone_number: z.string().min(7).max(20), source: z.string().max(120).nullish() });

// Durable limits (shared across instances, migration 0035), the DEC-027 re-enable gate: a phone
// can be opted in at most twice a day (no texting a stranger over and over), and a global daily
// cap bounds SMS cost / Linq contact-slot exhaustion from rotated numbers.
const PER_PHONE_PER_DAY = 2;
const GLOBAL_PER_DAY = 200;
const DAY_MS = 24 * 60 * 60 * 1000;
// Per-source throttle so one host can't fan opt-in SMS across rotated phone numbers (toll-fraud).
const ipLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10 });

export async function POST(req: Request): Promise<NextResponse> {
  if (ipLimiter(getClientIp(req), Date.now())) {
    return jsonError('rate_limited', 429);
  }

  const body = await parseBody(req, Body);
  if (body instanceof NextResponse) return body;

  const phone = typedUsPhone(body.phone_number);
  if (!phone) return jsonError('invalid_phone', 400);

  if ((await isOverQuota(`optin:${phone}`, PER_PHONE_PER_DAY, DAY_MS)) || (await isOverQuota('optin:all', GLOBAL_PER_DAY, DAY_MS))) {
    return jsonError('rate_limited', 429);
  }

  // Who tried to sign up, and from where (DEC-126). Best-effort: never blocks the opt-in.
  await recordSignupIntent(phone, body.source);

  // Opt-in confirmation. Must stay aligned with the registered A2P 10DLC campaign's declared
  // opt-in message: brand name + recurring-automated disclosure + HELP + STOP.
  const welcome =
    "Hey! It's Penny from Tally 👋 You're opted in to recurring automated texts: expense confirmations, " +
    'account notifications & one-time login codes. Snap a receipt or text me an expense anytime. ' +
    'Msg & data rates may apply. Reply HELP for help, STOP to opt out.';

  try {
    // Linq shared line (DEC-089): register the number so their first text reaches us. No welcome
    // text: shared lines are inbound-first, so the page opens Messages and they text us instead.
    if (isLinq()) {
      // A failed add is logged inside addLinqContact; still let them through to Messages rather
      // than blame their number for our config.
      if (await addLinqContact(phone)) log.info('hero_optin_linq_registered', { phone: maskPhone(phone) });
      return NextResponse.json({ ok: true });
    }
    if (publicSmsNumber()) {
      await sendSms(phone, welcome);
      log.info('hero_optin_sent', { phone: maskPhone(phone) });
    } else {
      // No live number yet — log the lead so the CTA is testable pre-launch.
      log.info('hero_optin_simulated', { phone: maskPhone(phone) });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError('hero_optin_failed', err, { phone: maskPhone(phone) });
  }
}
