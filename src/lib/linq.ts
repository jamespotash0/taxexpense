// Linq (iMessage / RCS / SMS) provider: outbound send, iMessage extras, webhook signature check,
// inbound parse. Selected with MESSAGING_PROVIDER=linq; Twilio (./twilio.ts) stays wired as the
// alternative. API: Linq Partner API v3, https://docs.linqapp.com (Standard Webhooks).
//
// iMessage extras (DEC-087): tapbacks, threaded replies, screen effects, contact card. All are
// best-effort and iMessage-only; the plain text reply always carries the real information, so
// Android/SMS users (and any Linq hiccup) lose nothing.

import { createHmac, timingSafeEqual } from 'node:crypto';
import { requireEnv, optionalEnv } from './env';
import { log } from './log';
import type { InboundMessage } from './sms-handler';

const LINQ_API = 'https://api.linqapp.com/api/partner/v3';

function headers(): Record<string, string> {
  return { Authorization: `Bearer ${requireEnv('LINQ_API_KEY')}`, 'Content-Type': 'application/json' };
}

/** Optional iMessage extras for one outbound message. */
export interface SendOptions {
  /** The Linq chat to send in (from the inbound webhook). Without it Linq resolves the chat by number. */
  chatId?: string;
  /** Thread the reply under this message (e.g. the receipt photo a follow-up question is about). */
  replyTo?: string;
  /** Full-screen iMessage effect, e.g. 'confetti'. Ignored on SMS/RCS. */
  effect?: 'confetti' | 'celebration' | 'balloons' | 'fireworks' | 'sparkles';
}

async function postMessage(to: string, body: string, opts: SendOptions): Promise<Response> {
  const message: Record<string, unknown> = { parts: [{ type: 'text', value: body }] };
  if (opts.replyTo) message.reply_to = { message_id: opts.replyTo };
  if (opts.effect) message.effect = { type: 'screen', name: opts.effect };
  // An existing chat → send into it; otherwise POST /v3/messages lets Linq pick the line and allows
  // URLs in a first message (POST /v3/chats does not), which our replies contain.
  return opts.chatId
    ? fetch(`${LINQ_API}/chats/${encodeURIComponent(opts.chatId)}/messages`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ message }),
      })
    : fetch(`${LINQ_API}/messages`, { method: 'POST', headers: headers(), body: JSON.stringify({ to: [to], message }) });
}

/**
 * Add a number to the shared line's contact list (Hobby tier, 20-contact cap). This is the endpoint
 * `linq contacts add` calls; it is not in the public API docs, so it may change. Needs LINQ_ORG_ID
 * (`orgId` in ~/.linq/config.json). Returns false (logged, no PII) instead of throwing.
 */
export async function addLinqContact(phone: string): Promise<boolean> {
  const orgId = optionalEnv('LINQ_ORG_ID');
  if (!orgId) {
    log.warn('linq_contact_add_skipped', { reason: 'no_org_id' });
    return false;
  }
  const res = await fetch('https://prod.zero-service.linqapp.com/cli/contacts/add', {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ orgId, contactPhone: phone }),
  }).catch(() => null);
  // 409 = already on the list, which is the state we wanted.
  const ok = !!res && (res.ok || res.status === 409);
  if (!ok) log.warn('linq_contact_add_failed', { status: res?.status ?? null });
  else log.info('linq_contact_added', {});
  return ok;
}

/**
 * Send a text. If Linq rejects the extras (reply_to on an inbound id and effects are documented
 * loosely), retry once as a plain text so the reply always lands. An opted-out recipient (they
 * texted STOP) is 403 / code 2024: not retried.
 */
export async function sendLinq(to: string, body: string, opts: SendOptions = {}): Promise<string> {
  let res = await postMessage(to, body, opts);
  // Any rejection with extras attached (e.g. a feature the shared line doesn't support) → plain retry.
  if (!res.ok && (opts.replyTo || opts.effect)) {
    log.warn('linq_extras_rejected', { replyTo: !!opts.replyTo, effect: opts.effect ?? null });
    res = await postMessage(to, body, { chatId: opts.chatId });
  }
  // Shared (Hobby) line: a number not yet on the contact list is 403 / code 2008. Add it, retry once.
  // Still fails if they haven't texted us yet (shared lines are inbound-first).
  if (!res.ok && res.status === 403 && /\b2008\b/.test(await res.text()) && (await addLinqContact(to))) {
    res = await postMessage(to, body, { chatId: opts.chatId });
  }
  if (!res.ok) throw new Error(`linq_send_failed_${res.status}`);
  const data = (await res.json()) as { message?: { id?: string }; id?: string };
  return data.message?.id ?? data.id ?? '';
}

/**
 * The iMessage feel (DEC-086): mark the chat "Read" and show the "..." typing bubble while we
 * process. The bubble clears itself when our reply lands (or after ~90s). Best-effort.
 */
export async function showReadAndTyping(chatId: string): Promise<void> {
  const base = `${LINQ_API}/chats/${encodeURIComponent(chatId)}`;
  // In parallel so the bubble isn't stuck behind the read receipt's round trip. Log rejections:
  // a missing bubble (e.g. on a brand-new chat) was otherwise invisible.
  await Promise.all(
    (['typing', 'read'] as const).map(async (action) => {
      const res = await fetch(`${base}/${action}`, { method: 'POST', headers: headers() }).catch(() => null);
      if (!res?.ok) log.warn(`linq_${action}_failed`, { status: res?.status ?? null });
    }),
  );
}

/** Tapback a message (❤️ / 👍). Best-effort; iMessage only. */
export async function reactLinq(messageId: string, type: 'love' | 'like'): Promise<void> {
  const res = await fetch(`${LINQ_API}/messages/${encodeURIComponent(messageId)}/reactions`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ operation: 'add', type }),
  }).catch(() => null);
  if (res && !res.ok) log.warn('linq_reaction_failed', { status: res.status });
}

/**
 * Drop Penny's contact card (name + photo) into a chat so she shows up as "Penny" instead of a
 * number. Needs a prior outbound message in the chat. NOT supported on Linq's shared (free) line
 * (403 / 2005), so it's off unless LINQ_CONTACT_CARD=1; on a dedicated line, create the card once
 * with POST /v3/contact_card (see JOURNAL DEC-087), then set the flag. Returns whether it was shared.
 */
export async function shareContactCard(chatId: string): Promise<boolean> {
  if (optionalEnv('LINQ_CONTACT_CARD') !== '1') return false;
  const res = await fetch(`${LINQ_API}/chats/${encodeURIComponent(chatId)}/share_contact_card`, {
    method: 'POST',
    headers: headers(),
  }).catch(() => null);
  if (res && !res.ok) log.warn('linq_contact_card_failed', { status: res.status });
  return !!res?.ok;
}

/**
 * Verify a Linq webhook (Standard Webhooks): HMAC-SHA256 over `${id}.${timestamp}.${rawBody}`,
 * keyed with the base64 part of the `whsec_...` secret, compared against each `v1,<base64>`
 * entry in `webhook-signature`. Rejects timestamps more than 5 min off (replay protection).
 */
export function verifyLinqSignature(
  id: string | null,
  timestamp: string | null,
  signatureHeader: string | null,
  rawBody: string,
  nowMs: number = Date.now(),
): boolean {
  const secret = optionalEnv('LINQ_WEBHOOK_SECRET');
  if (!secret || !id || !timestamp || !signatureHeader) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowMs / 1000 - ts) > 300) return false;

  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.${rawBody}`).digest();
  return signatureHeader.split(' ').some((entry) => {
    const [version, sig] = entry.split(',');
    if (version !== 'v1' || !sig) return false;
    const got = Buffer.from(sig, 'base64');
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

interface LinqPart {
  type: string;
  value?: string;
  url?: string;
}

export interface LinqEvent {
  event_type?: string;
  data?: {
    id?: string;
    chat?: { id?: string };
    direction?: string;
    sender_handle?: { handle?: string };
    parts?: LinqPart[];
    // message.edited
    part?: { index?: number; text?: string };
    // message.failed
    chat_id?: string;
    message_id?: string;
    code?: number;
    reason?: string;
    service?: string | null;
  };
}

/**
 * Turn a `message.received` event (webhook_version 2026-02-03, pinned via ?version= on the
 * subscription URL) into our InboundMessage. Anything else returns null.
 */
export function parseLinqInbound(event: LinqEvent): InboundMessage | null {
  const d = event.data;
  if (event.event_type !== 'message.received' || !d || d.direction !== 'inbound') return null;
  const from = d.sender_handle?.handle;
  if (!from) return null;
  const parts = d.parts ?? [];
  const body = parts
    .filter((p) => p.type === 'text' && p.value)
    .map((p) => p.value)
    .join('\n');
  const mediaUrls = parts.filter((p) => p.type === 'media' && p.url).map((p) => p.url as string);
  const linq = d.id && d.chat?.id ? { messageId: d.id, chatId: d.chat.id } : undefined;
  return { from, body, numMedia: mediaUrls.length, mediaUrls, channel: 'sms', linq };
}

/** The text of one Linq message (e.g. ours that a user tapbacked). '' on any failure. */
export async function getLinqMessageText(messageId: string): Promise<string> {
  const res = await fetch(`${LINQ_API}/messages/${encodeURIComponent(messageId)}`, { headers: headers() }).catch(() => null);
  if (!res?.ok) {
    log.warn('linq_get_message_failed', { status: res?.status ?? null });
    return '';
  }
  const data = (await res.json().catch(() => ({}))) as { message?: { parts?: LinqPart[] }; parts?: LinqPart[] };
  const parts = data.message?.parts ?? data.parts ?? [];
  return parts.filter((p) => p.type === 'text' && p.value).map((p) => p.value).join('\n');
}

/** A user's tapback / emoji reaction on one of our messages, read as a reply (`reaction.added`). */
export interface LinqReaction {
  from: string;
  chatId: string;
  /** The message they reacted to (one of ours). */
  messageId: string;
  /** What the reaction says: yes (👍 ❤️), no (👎), or why (❓). */
  answer: 'yes' | 'no' | 'why';
}

const YES_EMOJI = /^(👍|❤️|♥️|👌|✅|🙏|💯|🫡|✔️)/u;
const NO_EMOJI = /^(👎|❌|🚫|🙅)/u;

/** Laugh, !!, stickers and other emoji are acknowledgements, not answers → null. Pure. */
export function parseLinqReaction(event: { event_type?: string; data?: unknown }): LinqReaction | null {
  if (event.event_type !== 'reaction.added') return null;
  const d = event.data as {
    is_from_me?: boolean;
    reaction_type?: string;
    custom_emoji?: string | null;
    chat_id?: string;
    message_id?: string;
    from?: string;
    from_handle?: { handle?: string };
  } | undefined;
  if (!d || d.is_from_me) return null;
  const from = d.from_handle?.handle ?? d.from;
  if (!from || !d.chat_id || !d.message_id) return null;
  const emoji = d.custom_emoji?.trim() ?? '';
  const answer =
    d.reaction_type === 'like' || d.reaction_type === 'love' || (d.reaction_type === 'custom' && YES_EMOJI.test(emoji))
      ? 'yes'
      : d.reaction_type === 'dislike' || (d.reaction_type === 'custom' && NO_EMOJI.test(emoji))
        ? 'no'
        : d.reaction_type === 'question'
          ? 'why'
          : null;
  return answer ? { from, chatId: d.chat_id, messageId: d.message_id, answer } : null;
}

/** A user edited one of their texts in iMessage (`message.edited`, inbound only). */
export interface LinqEdit {
  from: string;
  messageId: string;
  chatId: string;
  text: string;
}

export function parseLinqEdit(event: LinqEvent): LinqEdit | null {
  const d = event.data;
  if (event.event_type !== 'message.edited' || !d || d.direction !== 'inbound') return null;
  const from = d.sender_handle?.handle;
  const text = d.part?.text?.trim();
  if (!from || !d.id || !d.chat?.id || !text) return null;
  return { from, messageId: d.id, chatId: d.chat.id, text };
}
