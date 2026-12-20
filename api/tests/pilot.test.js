const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const env = require('../src/config/env');
const { createApp } = require('../src/app');
const { calculateRecoveryHours } = require('../src/routes/pilot.routes');

describe('Saathi Kamai Phase 5 — Pilot & Partner Validation', () => {
  it('computes recovery hours accurately and returns null on invalid/missing dates', () => {
    const hours = calculateRecoveryHours('2026-12-20T08:00:00Z', '2026-12-20T14:30:00Z');
    assert.equal(hours, 6.5);
    assert.equal(calculateRecoveryHours(null, '2026-12-20T14:30:00Z'), null);
    assert.equal(calculateRecoveryHours('2026-12-20T14:30:00Z', '2026-12-20T08:00:00Z'), null);
  });

  it('blocks unauthenticated access to pilot endpoints (401)', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v1/pilot/metrics');
    assert.equal(res.status, 401);
  });

  it('forbids customer role from verifying pilot partners (403)', async () => {
    const app = createApp();
    const token = jwt.sign(
      { sub: '00000000-0000-0000-0000-000000000001', email: 'customer@saathi.demo', role: 'CUSTOMER' },
      env.JWT_SECRET,
      { expiresIn: '1h' }
    );
    const res = await request(app)
      .patch('/api/v1/pilot/partners/00000000-0000-0000-0000-000000000002/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({ verification_status: 'VERIFIED' });
    assert.equal(res.status, 403);
  });
});
