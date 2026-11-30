// US federal tax deadlines by business type (DEC-024, DEC-121). Pure logic: the reminder job, the
// /tax-season page, and Penny's "when are taxes due?" reply all read from here.
//
// Calendar-year taxpayers only. Dates that land on a weekend move to Monday; federal holidays are
// not modeled (reminders, not filing dates, and every message defers to a CPA).

import type { AppUser } from './users';

/** Who a deadline applies to. Sole props, single-member LLCs and unknowns file as individuals. */
export type TaxGroup = 'individual' | 's_corp' | 'c_corp';
export type DeadlineTopic = 'estimated' | 'filing' | 'extended' | '1099';

export function taxGroup(entity: AppUser['entity_type'] | string | null | undefined): TaxGroup {
  return entity === 's_corp' ? 's_corp' : entity === 'c_corp' ? 'c_corp' : 'individual';
}

interface Deadline {
  id: string;
  label: string;
  month: number; // 1-12
  day: number;
  topic: DeadlineTopic;
  who: TaxGroup[];
}

const ALL: TaxGroup[] = ['individual', 's_corp', 'c_corp'];
const PEOPLE: TaxGroup[] = ['individual', 's_corp']; // owners who pay individual estimates

export const DEADLINES: Deadline[] = [
  { id: 'q4', label: 'Q4 estimated taxes', month: 1, day: 15, topic: 'estimated', who: PEOPLE },
  { id: '1099nec', label: '1099-NEC forms for contractors', month: 1, day: 31, topic: '1099', who: ALL },
  { id: 'scorp', label: 'S-corp return (Form 1120-S)', month: 3, day: 15, topic: 'filing', who: ['s_corp'] },
  { id: 'filing', label: 'personal tax return (Form 1040)', month: 4, day: 15, topic: 'filing', who: PEOPLE },
  { id: 'ccorp', label: 'corporate return (Form 1120)', month: 4, day: 15, topic: 'filing', who: ['c_corp'] },
  { id: 'q1', label: 'Q1 estimated taxes', month: 4, day: 15, topic: 'estimated', who: ALL },
  { id: 'q2', label: 'Q2 estimated taxes', month: 6, day: 15, topic: 'estimated', who: ALL },
  { id: 'q3', label: 'Q3 estimated taxes', month: 9, day: 15, topic: 'estimated', who: ALL },
  { id: 'scorp_ext', label: 'extended S-corp return, if you filed an extension', month: 9, day: 15, topic: 'extended', who: ['s_corp'] },
  { id: 'ext', label: 'extended returns, if you filed an extension', month: 10, day: 15, topic: 'extended', who: ALL },
  { id: 'ccorp_q4', label: 'Q4 corporate estimated taxes', month: 12, day: 15, topic: 'estimated', who: ['c_corp'] },
];

/** Page anchor on /tax-season for each topic (Penny links straight to it). */
export const TOPIC_ANCHOR: Record<DeadlineTopic, string> = {
  estimated: 'estimated-taxes',
  filing: 'your-return',
  extended: 'extensions',
  '1099': '1099s',
};

export interface DueDate {
  dateISO: string; // YYYY-MM-DD, weekend-shifted
  daysUntil: number;
  labels: string[]; // same-date deadlines grouped (e.g. Apr 15 = return + Q1)
  topics: DeadlineTopic[];
}

const DAY = 86400000;
const utcMidnight = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/** Saturday/Sunday → the following Monday. */
function businessDay(ms: number): number {
  const dow = new Date(ms).getUTCDay();
  return dow === 6 ? ms + 2 * DAY : dow === 0 ? ms + DAY : ms;
}

/** Next (weekend-shifted) occurrence on or after today. */
function nextOccurrence(month: number, day: number, todayMs: number): number {
  const year = new Date(todayMs).getUTCFullYear();
  const thisYear = businessDay(Date.UTC(year, month - 1, day));
  return thisYear >= todayMs ? thisYear : businessDay(Date.UTC(year + 1, month - 1, day));
}

function grouped(today: Date, group: TaxGroup | null): DueDate[] {
  const t = utcMidnight(today);
  const byDate = new Map<string, DueDate>();
  for (const dl of DEADLINES) {
    if (group && !dl.who.includes(group)) continue;
    const ms = nextOccurrence(dl.month, dl.day, t);
    const dateISO = new Date(ms).toISOString().slice(0, 10);
    const cur = byDate.get(dateISO) ?? { dateISO, daysUntil: Math.round((ms - t) / DAY), labels: [], topics: [] };
    cur.labels.push(dl.label);
    if (!cur.topics.includes(dl.topic)) cur.topics.push(dl.topic);
    byDate.set(dateISO, cur);
  }
  return [...byDate.values()].sort((a, b) => a.daysUntil - b.daysUntil);
}

/** Next (weekend-shifted) date of one deadline by id, as YYYY-MM-DD. */
export function nextDateOf(id: string, today: Date): string {
  const dl = DEADLINES.find((d) => d.id === id);
  if (!dl) throw new Error(`unknown deadline ${id}`);
  return new Date(nextOccurrence(dl.month, dl.day, utcMidnight(today))).toISOString().slice(0, 10);
}

/** The next `n` deadline dates for this group, soonest first. */
export function upcomingDeadlines(today: Date, group: TaxGroup, n = 4): DueDate[] {
  return grouped(today, group).slice(0, n);
}

/** Deadline dates exactly `leadDays` away (default 7 and 1). Null group = every deadline. */
export function remindersDueOn(today: Date, leadDays: number[] = [7, 1], group: TaxGroup | null = null): DueDate[] {
  return grouped(today, group).filter((d) => leadDays.includes(d.daysUntil));
}

export function niceDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

const joinLabels = (labels: string[]) =>
  labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;

/** The /tax-season link for a group, optionally deep-linked to a topic. */
export function taxSeasonUrl(base: string, group: TaxGroup, topic?: DeadlineTopic): string {
  return `${base}/tax-season?type=${group}${topic ? `#${TOPIC_ANCHOR[topic]}` : ''}`;
}

/** The reminder text for one due date. Information and a link only, never filing help. */
export function reminderText(due: DueDate, group: TaxGroup, base: string): string {
  const when = due.daysUntil === 1 ? 'tomorrow' : `in ${due.daysUntil} days`;
  return (
    `📅 Heads up: ${joinLabels(due.labels)}, due ${when} (${niceDate(due.dateISO)}). ` +
    `What it means and where to go: ${taxSeasonUrl(base, group, due.topics[0])}. General info, not tax advice. Confirm with your CPA.`
  );
}

export type TaxQuestion = 'deadlines' | 'extension' | '1099';

/** A plain question about tax dates, extensions or 1099s, never an expense ("50 1099 filing fee"). */
export function matchTaxQuestion(text: string): TaxQuestion | null {
  const t = text.toLowerCase();
  if (/\d/.test(t.replace(/1099s?|20\d\d/g, ''))) return null; // has an amount → it's an expense
  if (/\bextension\b|\bextend\b|more time to file/.test(t)) return 'extension';
  if (/\b1099/.test(t)) return '1099';
  if (/\b(deadlines?|due dates?)\b/.test(t) || /\btax(es)?\b.*\b(due|deadline)\b/.test(t) || /\bwhen\b.*\b(file|pay)\b.*\btax/.test(t)) {
    return 'deadlines';
  }
  return null;
}

/** Penny's fixed reply to a tax-info question: dates from code, a link, and the CPA line. */
export function taxQuestionReply(kind: TaxQuestion, group: TaxGroup, today: Date, base: string): string {
  if (kind === 'extension') {
    const by = (id: string) => niceDate(nextDateOf(id, today));
    const ask =
      group === 's_corp'
        ? `Request it by the original due date: Form 7004 for the S-corp by ${by('scorp')}, and Form 4868 for your personal return by ${by('filing')}.`
        : group === 'c_corp'
          ? `Request it with Form 7004 by the original due date, ${by('ccorp')}.`
          : `Request it with Form 4868 by the original due date, ${by('filing')}.`;
    return (
      `${ask} It's automatic, no reason needed. It gives you more time to file, not to pay, ` +
      `so pay what you expect to owe by that date. More: ${taxSeasonUrl(base, group, 'extended')}. Confirm with your CPA.`
    );
  }
  if (kind === '1099') {
    const due = upcomingDeadlines(today, group, 20).find((d) => d.topics.includes('1099'));
    return (
      `If you paid a contractor for work, you may need to send them a 1099-NEC${due ? `, due ${niceDate(due.dateISO)}` : ''}. ` +
      `I log those payments as Contract Labor so your export shows who you paid. More: ${taxSeasonUrl(base, group, '1099')}. Confirm with your CPA.`
    );
  }
  const next = upcomingDeadlines(today, group, 3)
    .map((d) => `${niceDate(d.dateISO)}: ${joinLabels(d.labels)}`)
    .join('\n');
  return `Your next tax dates:\n${next}\n\nWhat each one means: ${taxSeasonUrl(base, group)}. Confirm with your CPA.`;
}
