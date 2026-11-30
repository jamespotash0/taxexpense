// Private beta (billing off until STRIPE_SECRET_KEY is set): welcome copy flips with the switch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onboardingWelcome } from './prompts';

test('beta welcome names the spot; billing-live welcome names the trial', () => {
  const saved = process.env.STRIPE_SECRET_KEY;
  try {
    delete process.env.STRIPE_SECRET_KEY;
    assert.match(onboardingWelcome(4, 15), /You're #4 of 15 in our private beta/);
    assert.match(onboardingWelcome(), /You're in our private beta/);
    assert.doesNotMatch(onboardingWelcome(4, 15), /trial/);

    process.env.STRIPE_SECRET_KEY = 'sk_test';
    assert.match(onboardingWelcome(4, 15), /21-day free trial/);
    assert.doesNotMatch(onboardingWelcome(4, 15), /beta/);
  } finally {
    if (saved === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = saved;
  }
});
