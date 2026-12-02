// /start — "text us to get started" (DEC-056, supersedes DEC-048/049). Onboarding now happens
// ENTIRELY over SMS; this page's only job is to hand the visitor to the text thread (or, on a
// computer where sms: dead-ends, tell them to text from their phone) and offer a login link for
// returning users. The old multi-step web question funnel was removed — its answers never
// reached the SMS flow (no phone to key on), so users got re-asked. See JOURNAL DEC-056.
// Visual: AuthSplit (form left, pastel-wash iMessage thread right on desktop), shared with /login.
import Link from 'next/link';
import { getI18n } from '@/i18n/server';
import { formatUsPhone } from '@/lib/phone';
import { publicSmsNumber, isLinq } from '@/lib/env';
import { StartTextButton } from '@/components/StartTextButton';
import { AuthSplit } from '@/components/AuthSplit';
import { TrafficSource } from '@/components/TrafficSource';

export const metadata = { title: 'Get started' };

export default async function StartPage() {
  const { t } = await getI18n();
  const o = t.onboarding;
  // Fall back to a placeholder (reserved 555-01xx fictional range) so the page always shows a
  // number to text even before the real Twilio number is wired. A real env number always wins.
  const rawNumber = publicSmsNumber() || '+1 (415) 555-0134';
  const number = formatUsPhone(rawNumber);
  const smsHref = `sms:${rawNumber.replace(/[^\d+]/g, '')}?&body=${encodeURIComponent('Hi Tally')}`;
  // Linq: the visitor enters their number first, so copy can't say "text this number" yet.
  const register = isLinq();

  return (
    <AuthSplit
      footer={
        <>
          {o.startHaveAccount}{' '}
          <Link href="/login" className="font-medium text-[#101210] underline decoration-black/20 underline-offset-4 hover:decoration-[#101210]">
            {t.nav.login}
          </Link>
        </>
      }
    >
      <h1 className="text-balance text-[clamp(2.2rem,4vw,3rem)] font-medium leading-[1.05] tracking-[-0.04em]">{o.startTitle}</h1>
      <p className="mt-4 text-pretty text-[1.05rem] leading-[1.5] text-[#4a4d48]">{register ? o.startSubRegister : o.startSub}</p>

      {/* Visitors who land here straight from a launch link still get a channel (DEC-126). */}
      <TrafficSource />
      <StartTextButton
        register={register}
        number={number}
        smsHref={smsHref}
        t={{ text: o.startText, placeholder: o.startPhonePlaceholder, error: o.startPhoneError, addContact: o.startAddContact }}
      />

      <p className="mt-5 text-[0.88rem] text-[#6f726d]">{register ? o.startDesktopNoteRegister : o.startDesktopNote}</p>
      <p className="mt-1 text-[0.88rem] text-[#6f726d]">{o.startDisclaimer}</p>
      <p className="mt-4 text-[0.8rem] leading-relaxed text-[#8a8d88]">
        {o.startConsent}{' '}
        <Link href="/terms" className="underline decoration-black/20 underline-offset-2 hover:text-[#101210]">{t.footer.terms}</Link>
        {' · '}
        <Link href="/privacy" className="underline decoration-black/20 underline-offset-2 hover:text-[#101210]">{t.footer.privacy}</Link>
      </p>
    </AuthSplit>
  );
}
