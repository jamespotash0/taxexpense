// Sentry — browser init. Next.js loads this automatically on the client.
import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

  // Performance tracing sample rate (browser).
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1,

  enableLogs: true,
  debug: false,

  // Scripts injected by in-app browsers/extensions (e.g. app:///executors/200.js reading 'M_ID'
  // on Product Hunt traffic). Not our bundles, which all live under /_next/.
  denyUrls: [/^app:\/\/\/executors\//, /^(chrome|moz|safari(-web)?)-extension:\/\//],

  // Known third-party noise, none of it from our bundles:
  ignoreErrors: [
    /Object Not Found Matching Id:\d+, MethodName:/, // Microsoft Outlook/Teams link scanner
    /ResizeObserver loop/, // benign browser warning
    /_AutofillCallbackHandler/, // Facebook/Instagram in-app browser (iOS)
    /instantSearchSDKJSBridgeClearHighlight/, // Edge on iOS
    /Can't find variable: gmo/, // Google app on iOS
    /Java exception was raised during method invocation/, // Android in-app webviews
    /webkit\.messageHandlers/, // iOS in-app webviews
  ],

  // Crypto-wallet browser extensions inject into every page and reject with {code, message}
  // objects ("wallet must has at least one account", code 4001). Not our code, no stack; drop them.
  beforeSend(event) {
    const serialized = JSON.stringify(event.extra?.__serialized__ ?? '');
    return /wallet|ethereum|metamask|tronlink/i.test(serialized) ? null : event;
  },
});

// Surfaces slow client-side navigations as Sentry transactions.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
