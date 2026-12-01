'use client';

// Phase C surface for the month-end review AGENT (AGENTS-VS-WORKFLOWS.md Phase 2).
// Runs POST /api/agents/month-end-review (the agent), shows the draft it produced, lets the
// user edit it, and sends it to their accountant via .../send — the human-in-the-loop step.
// Past runs are listed on the side; picking one shows it in the draft slot.
//
// Copy is kept in one COPY object below rather than the i18n dictionaries: this is a beta
// feature and the agent's own output is English-only for now. Lift into src/i18n when it ships.
import { useCallback, useEffect, useState } from 'react';
import { useFormSubmit } from '@/lib/use-form-submit';

interface FlaggedItem { id: string; reason: string }
interface Draft {
  month: string;
  status: 'completed' | 'max_steps' | 'incomplete';
  summary: string;
  subject: string;
  body: string;
  flagged: FlaggedItem[];
}
export interface PastRun extends Draft {
  runId: string;
  createdAt: string;
}

const COPY = {
  running: 'Writing your email… (~30s)',
  rerun: 'Rewrite email',
  addEmailFirst: 'Add an accountant email in Settings first',
  flaggedTitle: 'Items the agent flagged',
  noFlags: 'Nothing needed flagging. The month looks documented.',
  subjectLabel: 'Subject',
  bodyLabel: 'Email (edit anything)',
  send: 'Send from Tally',
  sending: 'Sending…',
  sentTo: 'Sent to',
  draftOnly: 'This is a draft. Nothing is sent until you click “Send”.',
  historyTitle: 'Past reviews',
  noHistory: 'No past reviews yet.',
};

const STATUS_LABEL: Record<Draft['status'], string> = {
  completed: 'completed',
  max_steps: 'stopped early',
  incomplete: 'incomplete',
};

// 'YYYY-MM' → 'March 2026'. Falls back to the raw value if it isn't a recognizable month.
function monthLabel(month: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return month;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, 1);
  return date.toLocaleString('en-US', { month: 'long', year: 'numeric' });
}

function runDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** The summary + flagged list + editable draft + send control. Shared by the inline current-month
 *  view and the past-run modal so both stay identical. */
function DraftEditor({
  draft,
  subject,
  onSubject,
  body,
  onBody,
  onSend,
  sending,
  sendError,
  sentTo,
  hasAccountantEmail,
}: {
  draft: Draft;
  subject: string;
  onSubject: (v: string) => void;
  body: string;
  onBody: (v: string) => void;
  onSend: () => void;
  sending: boolean;
  sendError: string | null;
  sentTo: string | null;
  hasAccountantEmail: boolean;
}) {
  return (
    <div className="space-y-5">
      {/* Summary */}
      <div>
        <p className="text-[0.9375rem] leading-relaxed">{draft.summary}</p>
        <p className="mt-1 text-xs text-muted">{monthLabel(draft.month)}</p>
      </div>

      {/* Flagged items */}
      <div>
        <p className="text-sm font-semibold">{COPY.flaggedTitle}</p>
        {draft.flagged.length === 0 ? (
          <p className="mt-1 text-sm text-muted">{COPY.noFlags}</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {draft.flagged.map((f) => (
              <li key={f.id} className="rounded-2xl bg-warning-50 px-4 py-3 text-sm">
                <a href={`/receipts/${f.id}`} className="font-semibold text-warning-700 underline">
                  View expense
                </a>
                <span className="text-warning-700/85"> · {f.reason}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Editable draft */}
      <div className="space-y-3">
        <label className="label">
          {COPY.subjectLabel}
          <input
            value={subject}
            onChange={(e) => onSubject(e.target.value)}
            className="field mt-1.5 font-normal"
          />
        </label>
        <label className="label">
          {COPY.bodyLabel}
          <textarea
            value={body}
            onChange={(e) => onBody(e.target.value)}
            rows={12}
            className="field mt-1.5 text-sm font-normal leading-relaxed"
          />
        </label>
        <p className="text-xs text-muted">{COPY.draftOnly}</p>
      </div>

      {/* Send */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={onSend}
          disabled={sending || !hasAccountantEmail}
          title={hasAccountantEmail ? '' : COPY.addEmailFirst}
          className="btn btn-primary btn-sm"
        >
          {sending ? COPY.sending : COPY.send}
        </button>
        <a
          href={`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}
          className="btn btn-secondary btn-sm"
        >
          Open in my email app
        </a>
        {sendError && <p className="text-sm text-error-600">{sendError}</p>}
        {sentTo !== null && !sendError && (
          <p className="text-sm text-muted">{COPY.sentTo} {sentTo}</p>
        )}
      </div>
    </div>
  );
}

// Page layout for /dashboard/review: `children` (the user's own month summary, server-rendered)
// and the optional accountant draft in the main column; past reviews on the side. Picking a past
// review swaps it into the draft slot. `linkedRun` opens the run from the auto-draft text link.
export function MonthEndReview({
  hasAccountantEmail,
  month,
  initialRuns,
  linkedRun,
  children,
}: {
  hasAccountantEmail: boolean;
  month: string;
  initialRuns: PastRun[];
  linkedRun?: PastRun;
  children: React.ReactNode;
}) {
  const run = useFormSubmit();
  const send = useFormSubmit();
  const [history, setHistory] = useState<PastRun[]>(initialRuns);
  const [current, setCurrent] = useState<(Draft & { runId?: string; createdAt?: string }) | null>(
    linkedRun ?? initialRuns.find((r) => r.month === month) ?? null,
  );
  const [subject, setSubject] = useState(current?.subject ?? '');
  const [bodyText, setBodyText] = useState(current?.body ?? '');
  const [sentTo, setSentTo] = useState<string | null>(null);

  const show = useCallback((d: Draft & { runId?: string; createdAt?: string }) => {
    setCurrent(d);
    setSubject(d.subject);
    setBodyText(d.body);
    setSentTo(null);
  }, []);

  useEffect(() => {
    if (linkedRun) document.getElementById('accountant')?.scrollIntoView({ block: 'start' });
  }, [linkedRun]);

  async function review() {
    setSentTo(null);
    const { ok, data } = await run.submit<{ draft: Draft }>('/api/agents/month-end-review', {
      body: { month },
      errorMessage: 'The review could not run. Try again.',
    });
    if (ok && data?.draft) {
      show(data.draft);
      try {
        const res = await fetch('/api/agents/month-end-review');
        const h = await res.json();
        if (h?.ok && Array.isArray(h.runs)) setHistory(h.runs as PastRun[]);
      } catch {
        // History is supplementary.
      }
    }
  }

  async function sendDraft() {
    setSentTo(null);
    const { ok, data } = await send.submit<{ sent_to: string }>('/api/agents/month-end-review/send', {
      body: { subject, body: bodyText },
      errorMessage: 'Could not send the draft.',
    });
    if (ok) setSentTo(data?.sent_to ?? '');
  }

  const viewingPast = current && current.month !== month;

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start lg:gap-10">
      <div className="min-w-0 space-y-10">
        {children}

        <section id="accountant" className="scroll-mt-24 rounded-2xl border border-border p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold tracking-[-0.02em]">
                {viewingPast ? `${monthLabel(current.month)} email to your accountant` : 'Email your accountant'}
              </h2>
              <p className="mt-1 max-w-prose text-sm text-muted">
                Tally writes an email about this month, with a summary and anything worth flagging. Edit it, then send it from Tally or your own email app.
              </p>
            </div>
            {viewingPast ? (
              <button onClick={() => setCurrent(history.find((r) => r.month === month) ?? null)} className="btn btn-secondary btn-sm">Back to this month</button>
            ) : (
              <button onClick={review} disabled={run.busy} className="btn btn-primary btn-sm">
                {run.busy ? COPY.running : current ? COPY.rerun : 'Compose email'}
              </button>
            )}
          </div>
          {run.error && <p className="mt-3 text-sm text-error-600">{run.error}</p>}
          {current && (
            <div className="mt-5 border-t border-border pt-5">
              <DraftEditor
                draft={current}
                subject={subject}
                onSubject={setSubject}
                body={bodyText}
                onBody={setBodyText}
                onSend={sendDraft}
                sending={send.busy}
                sendError={send.error}
                sentTo={sentTo}
                hasAccountantEmail={hasAccountantEmail}
              />
              {!hasAccountantEmail && (
                <p className="mt-3 text-sm text-muted">
                  <a href="/settings" className="font-medium text-foreground underline">Add your accountant&rsquo;s email</a> to send it.
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      <aside className="mt-10 lg:sticky lg:top-10 lg:mt-0">
        <h2 className="text-sm font-semibold">{COPY.historyTitle}</h2>
        {history.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{COPY.noHistory}</p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {history.map((r) => (
              <li key={r.runId}>
                <button
                  onClick={() => {
                    show(r);
                    document.getElementById('accountant')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  aria-current={current && 'runId' in current && current.runId === r.runId ? 'true' : undefined}
                  className="flex w-full flex-col gap-0.5 py-2.5 text-left text-sm hover:text-accent aria-[current]:font-semibold"
                >
                  <span className="font-medium">{monthLabel(r.month)}</span>
                  <span className="text-xs text-muted">
                    {r.flagged.length} flagged · {STATUS_LABEL[r.status]} · {runDate(r.createdAt)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
