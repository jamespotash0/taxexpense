// Minimal analytics shim. Sends events to Vercel Web Analytics, plus whatever else is wired up
// at runtime (GTM dataLayer, PostHog, gtag), and logs in dev. No-op on the server. This lets
// us A/B test now and swap in a real analytics tool later without touching call sites.
import { track as vercelTrack } from '@vercel/analytics';

type Props = Record<string, string | number | boolean>;

export function track(event: string, props: Props = {}): void {
  if (typeof window === 'undefined') return;
  const w = window as unknown as {
    dataLayer?: unknown[];
    posthog?: { capture?: (e: string, p?: Props) => void };
    gtag?: (...args: unknown[]) => void;
  };
  vercelTrack(event, props);
  (w.dataLayer ||= []).push({ event, ...props });
  w.posthog?.capture?.(event, props);
  w.gtag?.('event', event, props);
  if (process.env.NODE_ENV !== 'production') console.debug('[track]', event, props);
}
