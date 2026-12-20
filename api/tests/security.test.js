const test = require('node:test');
const assert = require('node:assert/strict');
const { checkSecret, checkUrl } = require('../scripts/preflight');

test('rejects missing secrets', () => {
  assert.equal(checkSecret('JWT_SECRET', ''), 'JWT_SECRET is missing');
});

test('rejects short secrets', () => {
  assert.equal(
    checkSecret('JWT_SECRET', 'short'),
    'JWT_SECRET must contain at least 32 characters'
  );
});

test('accepts sufficiently long secrets', () => {
  assert.equal(checkSecret('JWT_SECRET', 'a'.repeat(40)), null);
});

test('accepts valid HTTPS URLs', () => {
  assert.equal(checkUrl('SUPABASE_URL', 'https://example.supabase.co'), null);
});

test('rejects invalid URLs', () => {
  assert.equal(
    checkUrl('SUPABASE_URL', 'not-a-url'),
    'SUPABASE_URL is not a valid URL'
  );
});
