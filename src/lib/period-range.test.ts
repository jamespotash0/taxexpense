import { test } from 'node:test';
import assert from 'node:assert/strict';
import { periodRange } from './receipts';

test('period range: year, month (incl. leap Feb), junk', () => {
  assert.deepEqual(periodRange('2026'), ['2026-01-01', '2026-12-31']);
  assert.deepEqual(periodRange('2028-02'), ['2028-02-01', '2028-02-29']);
  assert.deepEqual(periodRange('2026-11'), ['2026-11-01', '2026-11-30']);
  assert.equal(periodRange('2026-13'), null);
  assert.equal(periodRange("2026'); drop"), null);
  assert.equal(periodRange(undefined), null);
});
