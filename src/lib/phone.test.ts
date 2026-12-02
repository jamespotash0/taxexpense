import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeToE164, formatUsPhone } from './phone';

test('normalizeToE164 handles common US formats', () => {
  assert.equal(normalizeToE164('+14155551234'), '+14155551234');
  assert.equal(normalizeToE164('4155551234'), '+14155551234');
  assert.equal(normalizeToE164('(415) 555-1234'), '+14155551234');
  assert.equal(normalizeToE164('1-415-555-1234'), '+14155551234');
  assert.equal(normalizeToE164('415.555.1234'), '+14155551234');
});

test('normalizeToE164 rejects junk', () => {
  assert.equal(normalizeToE164(''), null);
  assert.equal(normalizeToE164('hello'), null);
  assert.equal(normalizeToE164('12345'), null);
});

test('formatUsPhone renders +1 (XXX) XXX-XXXX', () => {
  assert.equal(formatUsPhone('+14155551234'), '+1 (415) 555-1234');
  assert.equal(formatUsPhone('4155551234'), '+1 (415) 555-1234');
  assert.equal(formatUsPhone('1-415-555-1234'), '+1 (415) 555-1234');
});

test('formatUsPhone passes through unparseable input unchanged', () => {
  assert.equal(formatUsPhone(''), '');
  assert.equal(formatUsPhone('+1 (415) 555-0134'), '+1 (415) 555-0134');
  assert.equal(formatUsPhone('+447911123456'), '+447911123456');
});

test('normalizeToE164 rejects non-US numbers (toll-fraud guard)', () => {
  assert.equal(normalizeToE164('+447911123456'), null); // UK
  assert.equal(normalizeToE164('+8801712345678'), null); // Bangladesh
  assert.equal(normalizeToE164('+33123456789'), null); // France
  assert.equal(normalizeToE164('447911123456'), null); // UK without +
});

test('typedUsPhone rejects 10-digit numbers with unassigned US area codes (international local numbers)', async () => {
  const { typedUsPhone } = await import('./phone-us');
  assert.equal(typedUsPhone('8981234808'), null); // 898 unassigned
  assert.equal(typedUsPhone('0661234991'), null); // area codes never start with 0
  assert.equal(typedUsPhone('9671234534'), null); // 967 unassigned
  assert.equal(typedUsPhone('(415) 555-2671'), '+14155552671');
  assert.equal(typedUsPhone('787 555 1676'), '+17875551676'); // Puerto Rico is +1
});
