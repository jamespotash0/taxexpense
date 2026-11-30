// Tax-deadline timing by business type, weekend shifts, and Penny's tax-question matcher (DEC-121).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { remindersDueOn, upcomingDeadlines, matchTaxQuestion, taxQuestionReply, reminderText, taxGroup } from './tax-deadlines';

const d = (iso: string) => new Date(`${iso}T12:00:00Z`);

test('7 days before Apr 15 → return + Q1 grouped on one date', () => {
  const r = remindersDueOn(d('2026-04-08'), [7], 'individual');
  assert.equal(r.length, 1);
  assert.equal(r[0].dateISO, '2026-04-15');
  assert.deepEqual(r[0].labels, ['personal tax return (Form 1040)', 'Q1 estimated taxes']);
});

test('a weekend deadline moves to Monday (Jan 31, 2027 is a Sunday)', () => {
  const r = remindersDueOn(d('2027-01-25'), [7], 'individual');
  assert.equal(r[0].dateISO, '2027-02-01');
  assert.deepEqual(r[0].topics, ['1099']);
});

test('S-corps get Mar 15; individuals do not', () => {
  assert.equal(remindersDueOn(d('2027-03-08'), [7], 's_corp')[0].labels[0], 'S-corp return (Form 1120-S)');
  assert.deepEqual(remindersDueOn(d('2027-03-08'), [7], 'individual'), []);
});

test('C-corps get the Dec 15 estimate, not the Jan 15 one', () => {
  const c = upcomingDeadlines(d('2026-12-01'), 'c_corp', 2).map((x) => x.labels[0]);
  assert.equal(c[0], 'Q4 corporate estimated taxes');
  assert.ok(!upcomingDeadlines(d('2026-12-01'), 'c_corp', 6).some((x) => x.labels.includes('Q4 estimated taxes')));
});

test('year boundary: after Dec 15 the next C-corp estimate is next December', () => {
  const next = upcomingDeadlines(d('2026-12-20'), 'c_corp', 10).find((x) => x.labels.includes('Q4 corporate estimated taxes'));
  assert.equal(next?.dateISO, '2027-12-15');
});

test('non-reminder day → nothing', () => {
  assert.deepEqual(remindersDueOn(d('2026-07-04')), []);
});

test('unknown / sole prop / LLC all file as individuals', () => {
  for (const e of [null, 'unknown', 'sole_prop', 'smllc'] as const) assert.equal(taxGroup(e), 'individual');
});

test('reminder text: info + deep link + CPA line', () => {
  const [due] = remindersDueOn(d('2027-01-08'), [7], 'individual');
  const m = reminderText(due, 'individual', 'https://tallywhy.com');
  assert.equal(m.split('. What')[0], '📅 Heads up: Q4 estimated taxes, due in 7 days (Jan 15)');
  assert.match(m, /tallywhy\.com\/tax-season\?type=individual#estimated-taxes/);
  assert.match(m, /not tax advice/);
});

test('tax questions are recognized; expenses with amounts are not', () => {
  assert.equal(matchTaxQuestion('when are taxes due?'), 'deadlines');
  assert.equal(matchTaxQuestion('what are my tax deadlines'), 'deadlines');
  assert.equal(matchTaxQuestion('can I get an extension'), 'extension');
  assert.equal(matchTaxQuestion('do I need to send 1099s'), '1099');
  assert.equal(matchTaxQuestion('do I need 1099s for 2026'), '1099');
  assert.equal(matchTaxQuestion('50 for 1099 filing software'), null);
  assert.equal(matchTaxQuestion('$30 lunch with a client'), null);
  assert.equal(matchTaxQuestion('turbotax 89'), null);
});

test('deadline reply lists dates for the user type with the page link', () => {
  const m = taxQuestionReply('deadlines', 's_corp', d('2027-02-10'), 'https://tallywhy.com');
  assert.match(m, /Mar 15: S-corp return \(Form 1120-S\)/);
  assert.match(m, /tax-season\?type=s_corp/);
});

test('extension reply says when to request it, per business type', () => {
  const day = d('2027-02-10');
  assert.match(taxQuestionReply('extension', 'individual', day, 'https://x'), /Form 4868 by the original due date, Apr 15\./);
  assert.match(taxQuestionReply('extension', 's_corp', day, 'https://x'), /Form 7004 for the S-corp by Mar 15, and Form 4868 for your personal return by Apr 15/);
  assert.match(taxQuestionReply('extension', 'c_corp', day, 'https://x'), /Form 7004 by the original due date, Apr 15/);
  assert.match(taxQuestionReply('extension', 'individual', day, 'https://x'), /not to pay/);
});
