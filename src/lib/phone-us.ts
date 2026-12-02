// Strict check for numbers a person TYPES (the /start form, login, co-owner invites). On top of
// normalizeToE164's +1 / 10-digit shape, it requires an assigned US area code and exchange, so an
// international visitor's 10-digit local number (e.g. an Indian mobile) is rejected instead of
// silently becoming a fake +1 number that can never text us (2026-12-01: 3 of 4 opt-ins were).
// Kept out of phone.ts: the full metadata is ~300KB, so client code loads this lazily on submit.
// Inbound texts keep the loose normalizeToE164: carrier numbers are real, and stale metadata must
// never block an actual texter.
// core + explicit metadata: the 'libphonenumber-js/max' entry breaks under the tsx test runner.
import { isValidPhoneNumber } from 'libphonenumber-js/core';
import metadata from 'libphonenumber-js/max/metadata';
import { normalizeToE164 } from './phone';

/** E.164 for a real US number, or null. */
export function typedUsPhone(input: string | null | undefined): string | null {
  const e164 = normalizeToE164(input);
  return e164 && isValidPhoneNumber(e164, metadata) ? e164 : null;
}
