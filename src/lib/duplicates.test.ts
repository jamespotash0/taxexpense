import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareVendors, pickDuplicate, duplicateQuestion, type DuplicateCandidate } from './duplicates';
import { duplicateAnswer } from './sms-handler';
import { pickPendingDuplicate } from './conversations';

const row = (o: Partial<DuplicateCandidate>): DuplicateCandidate => ({
  id: 'r1', vendor: 'Lincoln', amount_cents: 39900, transaction_date: '2026-11-28', created_at: '2026-11-28T15:00:00Z', ...o,
});
const input = { vendor: 'lincoln', amount_cents: 39900, transaction_date: '2026-11-30' };

test('compareVendors: same / unsure / different', () => {
  assert.equal(compareVendors('Lincoln', 'LINCOLN'), 'same');
  assert.equal(compareVendors('Adobe Inc.', 'adobe'), 'same');
  assert.equal(compareVendors('Lincoln Financial', 'Lincoln Auto'), 'unsure');
  assert.equal(compareVendors(null, 'Lincoln'), 'unsure');
  assert.equal(compareVendors('Lincoln', 'Adobe'), 'different');
});

test('pickDuplicate: same amount + vendor within 3 days is a hit', () => {
  assert.equal(pickDuplicate(input, [row({})])?.match, 'same');
});

test('pickDuplicate: outside the window, other vendor, or other amount is not', () => {
  assert.equal(pickDuplicate(input, [row({ transaction_date: '2026-10-28' })]), null); // last month's lease
  assert.equal(pickDuplicate(input, [row({ vendor: 'Adobe' })]), null);
  assert.equal(pickDuplicate(input, [row({ amount_cents: 39800 })]), null);
  assert.equal(pickDuplicate({ ...input, amount_cents: null }, [row({})]), null);
});

test('pickDuplicate: a clear match beats an uncertain one; question names it', () => {
  const hit = pickDuplicate(input, [row({ id: 'u', vendor: null }), row({ id: 's' })]);
  assert.equal(hit?.receipt.id, 's');
  assert.match(duplicateQuestion(hit!), /already logged \$399\.00 at Lincoln/);
});

test('duplicateAnswer: "different one" logs even with a leading no', () => {
  assert.equal(duplicateAnswer('yes'), 'yes');
  assert.equal(duplicateAnswer("no it's a different one"), 'yes');
  assert.equal(duplicateAnswer('no'), 'no');
  assert.equal(duplicateAnswer('same one'), 'no');
  assert.equal(duplicateAnswer('what was the category'), null);
});

test('pickPendingDuplicate: only while our newest reply is the duplicate question', () => {
  const held = { input: { ...input } as never, photoPath: null, category: null, confidence: null };
  const q = { context_state: 'awaiting_duplicate', pending_data: { heldExpense: held }, created_at: '2026-11-30T10:00:00Z' };
  assert.equal(pickPendingDuplicate([q]), held);
  assert.equal(pickPendingDuplicate([q, { context_state: null, pending_data: null, created_at: '2026-11-30T10:05:00Z' }]), null);
});
