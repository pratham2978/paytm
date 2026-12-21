const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const env = require('../src/config/env');
const { createApp } = require('../src/app');
const {
  calculateNetworkMetrics,
  calculateContributionMargin,
  evaluatePartnerScorecard,
} = require('../src/services/scaleEngine');

describe('Saathi Kamai Phase 6 — Scale, Analytics & Expansion', () => {
  it('computes network fulfilment, recovery, and verification rates accurately', () => {
    const m = calculateNetworkMetrics({
      validRequests: 10,
      acceptedBookings: 8,
      eligibleCases: 5,
      returnedCases: 4,
      totalRecoveryHours: 24,
      completedRecoveryCases: 4,
      submittedRecords: 20,
      verifiedRecords: 18,
    });
    assert.equal(m.partner_fulfilment_rate_pct, 80);
    assert.equal(m.recovery_rate_pct, 80);
    assert.equal(m.avg_recovery_hours, 6);
    assert.equal(m.verification_success_pct, 90);
  });

  it('computes contribution per booking and flags partner suspension alerts', () => {
    assert.equal(calculateContributionMargin({ revenuePerBooking: 75, variableCostsPerBooking: 30 }), 45);
    const bad = evaluatePartnerScorecard({ accepted: 1, totalRequests: 5, cancellations: 3, complaints: 1 });
    assert.equal(bad.status, 'SUSPENSION_ALERT');
    const good = evaluatePartnerScorecard({ accepted: 4, totalRequests: 4, cancellations: 0, complaints: 0 });
    assert.equal(good.status, 'HEALTHY');
  });

  it('blocks unauthenticated and customer-role access to /api/v1/network/operations', async () => {
    const app = createApp();
    const unauth = await request(app).get('/api/v1/network/operations');
    assert.equal(unauth.status, 401);

    const token = jwt.sign(
      { sub: '00000000-0000-0000-0000-000000000001', email: 'customer@saathi.demo', role: 'CUSTOMER' },
      env.JWT_SECRET,
      { expiresIn: '1h' }
    );
    const forbidden = await request(app)
      .get('/api/v1/network/operations')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(forbidden.status, 403);
  });
});
