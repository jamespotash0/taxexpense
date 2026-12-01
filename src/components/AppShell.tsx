// App chrome for every logged-in surface. Applies the app world (.app tokens in globals.css +
// Geist) without touching the landing page. Desktop (lg+): B2B-style left sidebar.
// Phone/tablet: slim top bar + bottom tab bar.
import Link from 'next/link';
import { Geist } from 'next/font/google';
import { Icon, type IconName } from '@/components/AppIcons';
import { TallyMark } from '@/components/SiteHeader';

const geist = Geist({ subsets: ['latin'], variable: '--font-app', display: 'swap' });

type Tab = 'home' | 'cleanup' | 'review' | 'tax' | 'settings' | 'billing' | 'agency';
// Sidebar footer group. Billing is desktop-only in nav; phones reach it from Settings (tab bar is full).
const FOOTER: Tab[] = ['billing', 'settings'];

interface NavCopy {
  home: string;
  cleanup: string;
  settings: string;
  agency: string;
  logout: string;
}

export function AppShell({
  children,
  nav,
  active,
  showAgency = false,
  wordmarkHref = '/dashboard',
  width = 'max-w-3xl',
}: {
  children: React.ReactNode;
  /** Omit for public/reference pages: wordmark only, no tabs. */
  nav?: NavCopy;
  active?: Tab;
  showAgency?: boolean;
  wordmarkHref?: string;
  width?: string;
}) {
  // New tabs are English-only (DEC-122: Spanish localization paused).
  const tabs: { key: Tab; href: string; icon: IconName; label: string; short?: string }[] = nav
    ? [
        { key: 'home', href: '/dashboard', icon: 'home', label: 'Activity' },
        { key: 'cleanup', href: '/dashboard/cleanup', icon: 'list', label: 'To do' },
        { key: 'review', href: '/dashboard/review', icon: 'mail', label: 'Month-end review', short: 'Review' },
        { key: 'tax', href: '/dashboard/tax-season', icon: 'calendar', label: 'Tax season', short: 'Taxes' },
        ...(showAgency ? [{ key: 'agency' as Tab, href: '/agency', icon: 'building' as IconName, label: nav.agency }] : []),
        { key: 'billing', href: '/settings/billing', icon: 'card', label: 'Plan & billing' },
        { key: 'settings', href: '/settings', icon: 'gear', label: nav.settings },
      ]
    : [];

  const logo = (
    <Link href={wordmarkHref} className="flex items-center gap-2 rounded-xl">
      <TallyMark className="h-7 w-7" />
      <span className="text-[1.15rem] font-semibold tracking-[-0.03em]">Tally</span>
    </Link>
  );

  const logout = nav && (
    <form action="/api/auth/logout" method="post" className="flex">
      <button type="submit" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-fill hover:text-foreground">
        <Icon name="logout" size={18} />
        <span className="hidden sm:inline">{nav.logout}</span>
        <span className="sr-only sm:hidden">{nav.logout}</span>
      </button>
    </form>
  );

  return (
    <div className={`app ${geist.variable} flex min-h-screen flex-1 flex-col`}>
      {/* Desktop sidebar */}
      {nav && (
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-border bg-[#fafaf8] px-3 py-5 lg:flex">
          <div className="px-3">{logo}</div>
          <nav aria-label="Primary" className="mt-8 flex flex-col gap-0.5">
            {tabs.filter((t) => !FOOTER.includes(t.key)).map((t) => (
              <SideLink key={t.key} tab={t} active={active === t.key} />
            ))}
          </nav>
          <div className="mt-auto flex flex-col gap-0.5 border-t border-border pt-3">
            {tabs.filter((t) => FOOTER.includes(t.key)).map((t) => (
              <SideLink key={t.key} tab={t} active={active === t.key} />
            ))}
            {logout}
          </div>
        </aside>
      )}

      <div className={nav ? 'flex flex-1 flex-col lg:pl-60' : 'flex flex-1 flex-col'}>
        {/* Phone/tablet top bar (desktop uses the sidebar) */}
        <header className={`sticky top-0 z-30 border-b border-border/70 bg-white/90 backdrop-blur-md ${nav ? 'lg:hidden' : ''}`}>
          <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between px-4 sm:h-16 sm:px-6">
            {logo}
            {logout}
          </div>
        </header>

        <main className={`mx-auto w-full ${width} flex-1 px-4 pb-28 pt-5 sm:px-6 sm:pb-16 sm:pt-8 lg:px-10 lg:pt-10`}>{children}</main>
      </div>

      {nav && (
        <nav
          aria-label="Primary"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border/70 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
        >
          <div className="mx-auto flex max-w-lg justify-around">
            {tabs.filter((t) => t.key !== 'billing').map((t) => (
              <Link
                key={t.key}
                href={t.href}
                aria-current={active === t.key ? 'page' : undefined}
                className={`flex min-w-14 flex-col items-center gap-1 px-2 pb-2 pt-2.5 text-[0.6875rem] font-semibold ${
                  active === t.key ? 'text-foreground' : 'text-muted'
                }`}
              >
                <Icon name={t.icon} size={22} />
                {t.short ?? t.label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}

function SideLink({ tab, active }: { tab: { href: string; icon: IconName; label: string }; active: boolean }) {
  return (
    <Link
      href={tab.href}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
        active ? 'bg-white text-foreground shadow-[0_1px_2px_rgba(16,18,16,0.06),0_0_0_1px_rgba(16,18,16,0.06)]' : 'text-muted hover:bg-fill hover:text-foreground'
      }`}
    >
      <Icon name={tab.icon} size={18} />
      {tab.label}
    </Link>
  );
}
