// checkComposedReply: the composed log SMS must carry the computed facts (amount, deduction %),
// avoid advice phrasing, and ask at most one question; otherwise the fixed fallback is sent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkComposedReply } from './categorize';
import type { ExpenseInput } from './categorize';

const meal = { amount_cents: 9240, business_miles: null } as ExpenseInput;
const link = 'https://tallywhy.com/irc/274';

test('passes a correct reply, in any money format', () => {
  assert.equal(checkComposedReply(`Got it! $92.40 at Sweetgreen, client meal, 50% deductible per §274 (${link}).`, meal, 50), null);
  assert.equal(checkComposedReply('Got it! $100 to Anthropic, software, 100% deductible.', { amount_cents: 10000 } as ExpenseInput, 100), null);
  assert.equal(checkComposedReply('Logged $1,842.16 at Delta, travel, 100% deductible.', { amount_cents: 184216 } as ExpenseInput, 100), null);
  assert.equal(checkComposedReply('Logged $92.40 at Sweetgreen, 50% deductible. Who was it with?', meal, 50), null);
});

test('"Not 100% sure" (category micro-confirm) is not a deduction %', () => {
  assert.equal(checkComposedReply("$92.40 at Sweetgreen, 50% deductible. Not 100% sure on the category, so reply with the right one if that's off!", meal, 50), null);
});

test('catches a wrong or missing deduction %', () => {
  assert.equal(checkComposedReply('Got it! $92.40 at Sweetgreen, 100% deductible.', meal, 50), 'pct_mismatch');
  assert.equal(checkComposedReply('Got it! $92.40 at Sweetgreen, logged as a meal.', meal, 50), 'pct_mismatch');
});

test('personal (0%) needs no percent but rejects a nonzero one', () => {
  const p = { amount_cents: 1200 } as ExpenseInput;
  assert.equal(checkComposedReply("Logged $12.00 at Target as personal, so it won't be deducted.", p, 0), null);
  assert.equal(checkComposedReply('Logged $12.00 at Target, 100% deductible.', p, 0), 'pct_mismatch');
});

test('catches a wrong amount; mileage and amountless skip the amount check', () => {
  assert.equal(checkComposedReply('Got it! $29.40 at Sweetgreen, 50% deductible.', meal, 50), 'amount_missing');
  assert.equal(checkComposedReply('Logged 40 miles to Acme, 100% deductible.', { amount_cents: 2900, business_miles: 40 } as ExpenseInput, 100), null);
  assert.equal(checkComposedReply('Logged lunch at Sweetgreen, 50% deductible.', { amount_cents: null } as ExpenseInput, 50), null);
});

test('the IRC link number never counts as the amount', () => {
  assert.equal(checkComposedReply(`Logged at Staples, 100% deductible (https://tallywhy.com/irc/162).`, { amount_cents: 16200 } as ExpenseInput, 100), 'amount_missing');
});

test('catches advice phrasing and stacked questions', () => {
  assert.equal(checkComposedReply('$92.40 at Sweetgreen, 50% deductible. You should keep the receipt.', meal, 50), 'banned_phrase');
  assert.equal(checkComposedReply('$92.40, 50% deductible, audit-ready!', meal, 50), 'banned_phrase');
  assert.equal(checkComposedReply('$92.40, 50% deductible. Who was it with? What was it for?', meal, 50), 'two_questions');
});
