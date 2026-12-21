const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createApp } = require('../src/app');
const {
  calculateBufferContribution,
  detectIncomeShock,
  evaluateInsuranceEligibility,
  calculateFloatOffer,
  matchBenefits,
} = require('../src/services/protectionEngine');
const {
  createDowntimeCasePayload,
  rankPartners,
  updateRecoveryStatus,
} = require('../src/services/continuityEngine');

describe('Saathi Kamai Phase 4 — Unified End-to-End Flow & Security', () => {
  it('blocks unauthenticated access to unified Kamai and Phase 2/3 routes (401)', async () => {
    const app = createApp();
    const endpoints = [
      ['get', '/api/v1/kamai/unified'],
      ['get', '/api/v1/income/passport'],
      ['get', '/api/v1/protection/overview'],
      ['get', '/api/v1/downtime'],
      ['get', '/api/v1/bookings'],
    ];

    for (const [method, url] of endpoints) {
      const res = await request(app)[method](url);
      assert.equal(res.status, 401, `Expected 401 on ${method.toUpperCase()} ${url}`);
    }
  });

  it('connects Phase 1 -> Phase 2 -> Phase 3 deterministic journey end-to-end', () => {
    // 1. Verified payout contributes 5% to savings buffer
    const reserve = calculateBufferContribution(4000, 0.05);
    assert.equal(reserve, 200);

    // 2. Income drop triggers shock detection
    const shock = detectIncomeShock({ currentIncome: 1500, p50Income: 4000, p10Income: 2400 });
    assert.equal(shock.shockDetected, true);

    // 3. Missing evidence blocks insurance auto-eligibility
    const ins = evaluateInsuranceEligibility({
      currentIncome: 1500,
      p50Income: 4000,
      waitingPeriodPassed: true,
      causeEvidenceVerified: false,
      activeDays: 5,
    });
    assert.equal(ins.decision, 'NOT_ELIGIBLE_YET');

    // 4. Kamai Float uses P10 and never approves a real loan
    const floatOffer = calculateFloatOffer({
      p10WeeklyIncome: 2400,
      verifiedWeeks: 9,
      bufferBalance: 500,
      requestedAmount: 6000,
    });
    assert.equal(floatOffer.status, 'SIMULATED_OFFER');
    assert.match(floatOffer.disclaimer, /No loan is approved/i);

    // 5. Benefit Finder cites sources
    const schemes = matchBenefits({ age: 27, hasBankAccount: true, isGigWorker: true });
    assert.ok(schemes.every((s) => Boolean(s.source_url) && s.requires_human_confirmation));

    // 6. Downtime -> Partner ranking -> Sequential recovery back to earning
    const dc = createDowntimeCasePayload({
      riderId: 'rider-1',
      vehicleType: 'ELECTRIC_SCOOTER',
      issueType: 'BREAKDOWN',
      description: 'Motor fault',
      latitude: 19.2403,
      longitude: 73.1305,
      needsTemporaryVehicle: true,
    });
    assert.equal(dc.status, 'REPORTED');

    const ranked = rankPartners([
      { id: 'unavailable', price_per_day: 150, distanceKm: 1, available_units: 0 },
      { id: 'demo_ev', price_per_day: 250, distanceKm: 2, available_units: 3 },
    ]);
    assert.equal(ranked[0].id, 'demo_ev');

    const s1 = updateRecoveryStatus('REPORTED', 'PARTNER_SELECTED');
    const s2 = updateRecoveryStatus(s1.status, 'SERVICE_STARTED');
    const s3 = updateRecoveryStatus(s2.status, 'VEHICLE_READY');
    const s4 = updateRecoveryStatus(s3.status, 'BACK_TO_EARNING');
    assert.equal(s4.status, 'BACK_TO_EARNING');
  });
});
