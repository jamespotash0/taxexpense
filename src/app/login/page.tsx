// Phone-OTP login page (TSNAP-035/036). The form is a client component; wrap in
// Suspense because it reads useSearchParams. Localized per DEC-026.
// Visual: AuthSplit (form left, pastel-wash thread panel right on desktop), shared with /start.
import Link from 'next/link';
import { Suspense } from 'react';
import { LoginForm } from '@/components/LoginForm';
import { AuthSplit } from '@/components/AuthSplit';
import { getI18n } from '@/i18n/server';

export const metadata = { title: 'Log in' };

export default async function LoginPage() {
  const { t } = await getI18n();

  return (
    <AuthSplit
      footer={
        // You can only log in after texting Tally once; everyone else goes to /start (the one
        // entry point, and the only way to register on the shared Linq line, DEC-089).
        <>
          {t.app.login.noAccount}{' '}
          <Link href="/start" className="font-medium text-[#d92d20] underline decoration-[#d92d20]/30 underline-offset-4 hover:decoration-[#d92d20]">
            {t.app.login.noAccountCtaFallback}
          </Link>
        </>
      }
    >
      <Suspense fallback={<p className="text-[0.95rem] text-[#6f726d]">{t.app.login.loading}</p>}>
        <LoginForm t={t.app.login} />
      </Suspense>
    </AuthSplit>
  );
}
