const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  detectIncomeShock,
  calculateBufferContribution,
  calculateBufferStatus,
  evaluateInsuranceEligibility,
  calculateFloatOffer,
  matchBenefits,
  createDecisionReceipt,
} = require('../src/services/protectionEngine');

describe('Saathi Kamai Phase 2 — Financial Protection Engine', () => {
  it('calculates exact 5% buffer contribution and coverage weeks', () => {
    assert.equal(calculateBufferContribution(4000), 200);
    assert.equal(calculateBufferContribution(3000), 150);
    assert.equal(calculateBufferContribution(2500), 125);
    const status = calculateBufferStatus({ balance: 500, weeklyEssentialExpenses: 2000 });
    assert.equal(status.coverageWeeks, 0.25);
  });

  it('detects income shock below 60% of P50', () => {
    const res = detectIncomeShock({ currentIncome: 1500, p50Income: 4000, p10Income: 2400 });
    assert.equal(res.shockDetected, true);
    assert.equal(res.severity, 'high');
    assert.equal(res.dropPercentage, 62.5);
    assert.equal(res.status, 'REQUIRES_REVIEW');
  });

  it('does not mark insurance eligible on low income alone without cause evidence', () => {
    const blocked = evaluateInsuranceEligibility({
      currentIncome: 1500,
      p50Income: 4000,
      waitingPeriodPassed: true,
      causeEvidenceVerified: false,
      activeDays: 5,
    });
    assert.equal(blocked.eligibleForReview, false);
    assert.equal(blocked.decision, 'NOT_ELIGIBLE_YET');

    const ready = evaluateInsuranceEligibility({
      currentIncome: 1500,
      p50Income: 4000,
      waitingPeriodPassed: true,
      causeEvidenceVerified: true,
      activeDays: 5,
    });
    assert.equal(ready.eligibleForReview, true);
    assert.equal(ready.decision, 'SEND_TO_HUMAN_REVIEW');
  });

  it('enforces 8-week history and conservative P10 formula in Kamai Float', () => {
    const shortHistory = calculateFloatOffer({
      p10WeeklyIncome: 2400,
      verifiedWeeks: 4,
      bufferBalance: 500,
      requestedAmount: 6000,
    });
    assert.equal(shortHistory.status, 'INSUFFICIENT_HISTORY');

    const offer = calculateFloatOffer({
      p10WeeklyIncome: 2400,
      verifiedWeeks: 9,
      bufferBalance: 500,
      requestedAmount: 6000,
    });
    assert.equal(offer.status, 'SIMULATED_OFFER');
    assert.equal(offer.maximumLimit, 5300);
    assert.equal(offer.suggestedAmount, 5300);
    assert.equal(offer.repaymentRate, 0.12);
    assert.match(offer.disclaimer, /No loan is approved or disbursed/i);
  });

  it('returns cited schemes and abstains when info is missing in Benefit Finder', () => {
    const missing = matchBenefits({ age: null, hasBankAccount: null, isGigWorker: null });
    assert.equal(missing[0].eligibility_status, 'INSUFFICIENT_INFO');
    assert.ok(missing[0].source_url);

    const matched = matchBenefits({ age: 27, hasBankAccount: true, isGigWorker: true });
    assert.equal(matched[0].eligibility_status, 'POTENTIALLY_ELIGIBLE');
    assert.equal(matched[0].requires_human_confirmation, true);
  });

  it('generates SHA-256 hashed decision receipt requiring human review', () => {
    const receipt = createDecisionReceipt({
      riderId: 'rider-1',
      decisionType: 'KAMAI_FLOAT',
      status: 'SIMULATED_OFFER',
      reason: 'Illustrative check',
      inputs: { p10: 2400 },
    });
    assert.equal(receipt.requiresHumanReview, true);
    assert.equal(receipt.receiptHash.length, 64);
  });
});
