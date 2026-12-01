// Shared layout for /login and /start. Desktop: a split screen, the form in a clean left column
// (logo top, switch link bottom) and the pastel-wash panel with Penny's thread on the right.
// Phone: one column, no panel.
import { TallyWordmark } from '@/components/SiteHeader';
import { HeroThread } from '@/components/HeroThread';

export function AuthSplit({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-white text-[#101210] lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex min-h-screen flex-col px-5 py-5 sm:px-10 lg:px-14 lg:py-8">
        <div className="flex h-[3.25rem] items-center">
          <TallyWordmark back />
        </div>
        <div className="flex flex-1 items-center py-10">
          <div className="w-full max-w-[28rem]">{children}</div>
        </div>
        <div className="text-[0.95rem] text-[#6f726d]">{footer}</div>
      </div>

      <div className="hidden p-3 lg:block">
        <div className="hero-wash sticky top-3 flex h-[calc(100vh-1.5rem)] items-center justify-center rounded-[32px] px-10">
          <div className="w-full max-w-[26rem]">
            <HeroThread />
          </div>
        </div>
      </div>
    </main>
  );
}
