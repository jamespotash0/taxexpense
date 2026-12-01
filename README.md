# Tally

**Your bank knows _what_ you spent, but not _why_. Tally captures both.**

Tally is a texting assistant (named Penny by default, and renamable) that captures the business
reason behind each expense, in the moment, for self-employed people. You text a receipt photo or a
few words like `$30 gas to client site`, and Tally:

1. Reads the vendor, amount and date from the photo or text.
2. Categorizes it under the IRC (US tax code) section it typically falls under.
3. Asks one follow-up question **only when IRS substantiation rules require it** (for example, who
   was at a business meal). Software, supplies and most other expenses are just logged.

Over the year that builds a clean, exportable record your accountant can use, instead of a scramble
every April.

> **Who it's for:** US sole proprietors and single-member LLCs who pay for business things from a
> mix of personal and business cards, and have nothing organized for tax time. Not for teams already
> on Mercury/Brex/Ramp + QuickBooks + an accountant.

### Try it

Go to **[tallywhy.com/start](https://tallywhy.com/start)**, enter your US mobile number, and text
your first expense. Tally is in a **private beta**: US phone numbers only, and a limited number of
spots.

---

## How it works

Tally is an **AI workflow, not an autonomous agent**: the code controls the flow and calls Claude
for specific, bounded tasks.

```
Inbound text or photo (Linq: iMessage / RCS / SMS; Twilio as fallback)
        │
        ▼
  Turn interpreter (Claude Haiku): what is this message, and which expense is it about?
  (new expense, answer to an open question, correction, late detail, question, command…)
  Obvious cases ("$30 gas", a bare "yes", a list number) skip the model entirely.
        │
        ▼  (new expense)
  Read + categorize (Claude Haiku; Claude Opus second opinion when unsure)
        │
        ▼
  Look up the substantiation rules for the category
        │
        ├─ General category ──► log it, done.
        └─ Strict category ───► ask for a receipt or one detail, only if required
                                 (meals, travel, lodging, gifts, vehicle)
        │
        ▼
  Reply in the thread (Claude Sonnet) · store in Supabase · review and export on the web
```

The **substantiation decision tree** is the heart of the product. It decides when Tally asks and
when it stays quiet ([`src/lib/substantiation.ts`](./src/lib/substantiation.ts)).

---

## Features

**Capture (over text)**
- Receipt photos and plain-text expenses, including several charges in one message
- AI categorization with the IRC section cited, and per-vendor memory of your corrections
- Smart substantiation: one question at a time, only when the rules require it
- Late details land on the right expense ("that lunch was with Sam from Acme")
- iMessage extras on Linq: tapback to answer, threaded replies, edit-to-correct
- Recurring expenses (subscriptions, rent) logged automatically once confirmed
- Profession-aware categorization from your business type

**Web app**
- Phone login with one-time codes
- Activity list with filters, and a receipt page to edit any field, add or remove the photo,
  or flag for your CPA. It shows only the details the category needs.
- To-do list of what still needs a receipt or detail
- Month-end review, with an optional AI-drafted note to your accountant
- Tax season page and plain-English IRC section pages
- CSV export (standard and QuickBooks-compatible) and "Email my accountant"
- Agency dashboard (read-only) for firms managing several creators

**Background jobs**
- Receipt reminders (capped, never nagging forever), recurring-expense checks, tax-deadline and
  trial reminders, month-end review drafts

---

## Tech stack

| Layer | Choice |
|------|--------|
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS v4 |
| Database + storage | Supabase (Postgres; private bucket with signed URLs for photos) |
| Messaging | Linq (iMessage / RCS / SMS), Twilio as fallback |
| AI | Claude Haiku 5.5 (routing, reading, categorizing), Claude Sonnet 5.5 (replies), Claude Opus 5.5 (second opinion) |
| Auth | Custom phone one-time codes |
| Payments | Stripe (off during the private beta) |
| Email | Resend |
| Monitoring | Sentry, Vercel Speed Insights, Vercel Web Analytics |
| Hosting | Vercel |

> **Framework rules:** this repo targets Next.js 16 / React 19 / Tailwind v4. See
> [`AGENTS.md`](./AGENTS.md) before writing framework code.

---

## Project structure

```
src/
├── app/
│   ├── api/
│   │   ├── linq/inbound/    # Linq webhook: the main entry point for messages
│   │   ├── sms/inbound/     # Twilio webhook (fallback provider)
│   │   ├── auth/            # Phone login: request / verify / logout
│   │   ├── receipts/        # Edit, delete, attach or remove a photo, CSV export
│   │   ├── cron/            # Scheduled reminders and jobs
│   │   ├── agents/          # Month-end review agent
│   │   ├── billing/         # Stripe checkout, portal, webhook
│   │   ├── traffic/         # Landing-page traffic sources (no personal data)
│   │   └── hero-optin/, email-accountant/, settings/, account/, cleanup/
│   ├── dashboard/           # Activity, to-do (cleanup), month-end review, tax season
│   ├── receipts/[id]/       # Receipt detail / editor
│   ├── agency/              # Agency dashboard
│   ├── start/, login/, settings/, pricing/
│   ├── irc/, tax-season/    # Public reference pages
│   └── privacy/, terms/
├── components/
├── i18n/                    # Copy (English; existing Spanish kept, not extended)
└── lib/                     # Core logic, most modules have a colocated *.test.ts
supabase/migrations/         # Numbered SQL migrations, apply in order
scripts/                     # Evals, red-team harness, cost report, screenshot tooling
docs-site/                   # End-user help site (VitePress)
```

Key modules in [`src/lib/`](./src/lib/):
- [`sms-handler.ts`](./src/lib/sms-handler.ts), [`turn.ts`](./src/lib/turn.ts),
  [`router.ts`](./src/lib/router.ts): inbound handling, the turn interpreter, routing
- [`expense.ts`](./src/lib/expense.ts), [`categorize.ts`](./src/lib/categorize.ts),
  [`ocr.ts`](./src/lib/ocr.ts): capture, categorization and replies
- [`substantiation.ts`](./src/lib/substantiation.ts): the IRS substantiation decision tree
- [`linq.ts`](./src/lib/linq.ts), [`twilio.ts`](./src/lib/twilio.ts): messaging providers
- [`agent.ts`](./src/lib/agent.ts), [`agents/`](./src/lib/agents/): month-end review agent
- [`csv.ts`](./src/lib/csv.ts): exports

---

## Getting started

### Prerequisites

- Node.js 20+
- A Supabase project, an Anthropic API key, and a Linq or Twilio account. Stripe and Resend are
  optional for local work.

### 1. Install

```bash
npm install
```

### 2. Configure environment

Create a `.env.local` in the project root:

```bash
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# App
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Anthropic
ANTHROPIC_API_KEY=
# Optional model overrides (defaults: claude-haiku-5-5, claude-sonnet-5-5, claude-opus-5-5)
# HAIKU_MODEL=
# SONNET_MODEL=
# OPUS_MODEL=

# Messaging: Linq (live provider)
MESSAGING_PROVIDER=linq
LINQ_API_KEY=
LINQ_ORG_ID=
LINQ_PHONE_NUMBER=
LINQ_WEBHOOK_SECRET=          # whsec_... from the webhook subscription

# Messaging: Twilio (fallback; used when MESSAGING_PROVIDER is unset)
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_PHONE_NUMBER=

# Stripe (billing stays hidden until STRIPE_SECRET_KEY is set)
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=

# Email (Resend)
RESEND_API_KEY=
RESEND_FROM=

# Cron / internal
CRON_SECRET=
SUBSCRIBE_LINK_SECRET=
ADMIN_NOTIFY_EMAIL=

# Monitoring (optional)
NEXT_PUBLIC_SENTRY_DSN=
```

### 3. Set up the database

Apply the numbered SQL migrations in [`supabase/migrations/`](./supabase/migrations/) in order
(`supabase db push`, or paste each into the SQL editor). Each one is idempotent.

### 4. Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). To test messaging locally, point a tunnel
(e.g. ngrok) at `/api/linq/inbound?version=2026-02-03` for Linq (`message.received` events), or
at `/api/sms/inbound` for Twilio.

---

## Scripts

| Command | What it does |
|---------|--------------|
| `npm run dev` | Next.js dev server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (`*.test.ts` under `src/`) |
| `npm run eval:turns` | Turn interpreter: what each message is and which expense it's about |
| `npm run eval:categorize` | Categorization accuracy |
| `npm run eval:merged` | Text parse + categorize in one call |
| `npm run eval:image` | Reading receipt photos |
| `npm run eval:conversation` | Multi-turn conversation flow |
| `npm run eval:profession` / `eval:profile-build` | Profession-aware categorization |
| `npm run cache:check` | Prompt-cache hit check |
| `npm run redteam` | Prompt-injection / safety harness |
| `npm run cost:report` | AI cost per user from logged usage |
| `npm run sim:onboarding` | Simulate the onboarding conversation |
| `npm run agent:smoke` | Smoke-test the month-end review agent |
| `npm run seed:agency` | Seed a demo agency |

Live evals call the API: the Haiku rate limit is about 50 requests a minute, so pace them.

---

## Behavioral rules (for any change touching the AI)

1. **Suggest, don't advise**: "typically falls under," not "you should."
2. **Cite IRC sections** on every categorization.
3. **Ask only when required**: the substantiation tree decides; never add questions.
4. **The text is the written record**: for strict-category expenses under $75, the user's message
   *is* the documentation.
5. Say **"documentation complete,"** never "audit-ready."
6. **The user has final say**: every AI decision can be overridden.
7. **Defer to professionals**: recommend a CPA for specific advice.

---

## Documentation

| Topic | File |
|------|------|
| System architecture (flows, data model, AI pipeline, security) | [`ARCHITECTURE.md`](./ARCHITECTURE.md) |
| End-user help site (VitePress) | [`docs-site/`](./docs-site/) |
| Framework rules | [`AGENTS.md`](./AGENTS.md) |
| Project memory for Claude Code | [`CLAUDE.md`](./CLAUDE.md) |

Product specs, prompts, the decision log (`JOURNAL.md`) and the current build snapshot
(`STATE.md`) live in `claude_files/`, a separate private repo cloned into this folder.

---

## Status

Private beta at **tallywhy.com**: US phone numbers only, a capped number of users, billing off until
Stripe is configured. "Tally" is a working name and may change. Open items: validation with real
self-employed users, legal review of the disclaimer, privacy policy and terms, and a CPA spot-check
of the IRC summaries.
