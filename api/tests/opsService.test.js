const test = require('node:test');
const assert = require('node:assert/strict');
const { validateReview } = require('../src/services/opsService');

test('accepts a valid human review decision', () => {
  const cleaned = validateReview(
    'REQUEST_MORE_INFO',
    '  The vehicle registration document is missing.  '
  );
  assert.equal(cleaned, 'The vehicle registration document is missing.');
});

test('rejects claim approval as a review decision', () => {
  assert.throws(() => {
    validateReview('APPROVE_CLAIM', 'Looks fine');
  }, /Invalid review decision/);
});

test('rejects claim rejection as a review decision', () => {
  assert.throws(() => {
    validateReview('REJECT_CLAIM', 'Mismatch');
  }, /Invalid review decision/);
});

test('requires a review reason', () => {
  assert.throws(() => {
    validateReview('REQUEST_MORE_INFO', '   ');
  }, /Review reason is required/);
});

test('rejects remarks longer than 2000 characters', () => {
  assert.throws(() => {
    validateReview('REQUEST_MORE_INFO', 'x'.repeat(2001));
  }, /Review reason is too long/);
});

test('allows escalation-only resolution', () => {
  assert.doesNotThrow(() => {
    validateReview('CLOSE_REQUEST', 'The escalation was reviewed and resolved.');
  });
});
