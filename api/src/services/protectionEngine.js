const crypto = require('crypto');

const RULES_VERSION = 'kamai-phase2-v1.0';

const SCHEME_CATALOG = [
  {
    scheme_id: 'PMSBY',
    name: 'Pradhan Mantri Suraksha Bima Yojana',
    category: 'accident_insurance',
    eligibility: { minimum_age: 18, maximum_age: 70, bank_account_required: true },
    benefits: { accidental_death: 200000, total_permanent_disability: 200000 },
    source_url: 'https://jansuraksha.gov.in/Forms-PMSBY.aspx',
    last_verified: '2026-12-20',
  },
  {
    scheme_id: 'PMJJBY',
    name: 'Pradhan Mantri Jeevan Jyoti Bima Yojana',
    category: 'life_insurance',
    eligibility: { minimum_age: 18, maximum_age: 50, bank_account_required: true },
    benefits: { life_cover: 200000 },
    source_url: 'https://jansuraksha.gov.in/Forms-PMJJBY.aspx',
    last_verified: '2026-12-20',
  },
  {
    scheme_id: 'ESHRAM',
    name: 'e-Shram Unorganised & Gig Worker Registry',
    category: 'social_security',
    eligibility: { minimum_age: 16, maximum_age: 59, bank_account_required: true, unorganised_or_gig: true },
    benefits: { uan_card: true, scheme_portability: true },
    source_url: 'https://eshram.gov.in/',
    last_verified: '2026-12-20',
  },
];

function detectIncomeShock({ currentIncome, p50Income, p10Income = 0, threshold = 0.60 }) {
  if (!Number.isFinite(currentIncome) || currentIncome < 0 || !Number.isFinite(p50Income) || p50Income <= 0) {
    throw new Error('Invalid income data');
  }

  const thresholdAmount = Math.round(p50Income * threshold * 100) / 100;
  const dropPercentage = ((p50Income - currentIncome) / p50Income) * 100;

  if (currentIncome < thresholdAmount) {
    return {
      shockDetected: true,
      severity: currentIncome < p10Income ? 'high' : 'moderate',
      currentIncome,
      normalIncome: p50Income,
      thresholdAmount,
      dropPercentage: Number(dropPercentage.toFixed(2)),
      status: 'REQUIRES_REVIEW',
    };
  }

  return {
    shockDetected: false,
    severity: 'none',
    currentIncome,
    normalIncome: p50Income,
    thresholdAmount,
    dropPercentage: Number(dropPercentage.toFixed(2)),
    status: 'NORMAL',
  };
}

function calculateBufferContribution(payout, rate = 0.05) {
  if (!Number.isFinite(payout) || payout <= 0) {
    throw new Error('Invalid payout');
  }
  return Math.round(payout * rate * 100) / 100;
}

function calculateBufferStatus({ balance, weeklyEssentialExpenses = 2000 }) {
  if (!Number.isFinite(balance) || balance < 0 || !Number.isFinite(weeklyEssentialExpenses) || weeklyEssentialExpenses <= 0) {
    throw new Error('Invalid expense amount');
  }
  return {
    balance: Math.round(balance * 100) / 100,
    weeklyEssentialExpenses,
    coverageWeeks: Number((balance / weeklyEssentialExpenses).toFixed(2)),
  };
}

function evaluateInsuranceEligibility({
  currentIncome,
  p50Income,
  waitingPeriodPassed = false,
  causeEvidenceVerified = false,
  activeDays = 0,
  minimumActiveDays = 5,
}) {
  if (!Number.isFinite(currentIncome) || !Number.isFinite(p50Income) || p50Income <= 0) {
    throw new Error('Invalid income data for insurance pre-check');
  }
  const incomeThreshold = p50Income * 0.60;
  const checks = {
    incomeDrop: currentIncome < incomeThreshold,
    waitingPeriod: Boolean(waitingPeriodPassed),
    causeEvidence: Boolean(causeEvidenceVerified),
    activeDays: Number(activeDays) >= minimumActiveDays,
  };
  const eligibleForReview = Object.values(checks).every(Boolean);

  return {
    eligibleForReview,
    checks,
    decision: eligibleForReview ? 'SEND_TO_HUMAN_REVIEW' : 'NOT_ELIGIBLE_YET',
    disclaimer: 'Pre-check simulation only. Final eligibility and payout decisions belong to a licensed insurer.',
  };
}

function calculateFloatOffer({ p10WeeklyIncome, verifiedWeeks, bufferBalance, requestedAmount }) {
  if (
    !Number.isFinite(p10WeeklyIncome) ||
    p10WeeklyIncome < 0 ||
    !Number.isFinite(verifiedWeeks) ||
    verifiedWeeks < 0 ||
    !Number.isFinite(bufferBalance) ||
    bufferBalance < 0 ||
    !Number.isFinite(requestedAmount) ||
    requestedAmount <= 0
  ) {
    throw new Error('Invalid credit assessment inputs');
  }

  if (verifiedWeeks < 8) {
    return {
      status: 'INSUFFICIENT_HISTORY',
      maximumLimit: 0,
      suggestedAmount: 0,
      repaymentRate: 0.12,
      weeklyRepaymentExample: 0,
      reason: 'At least 8 verified weeks are required.',
      disclaimer: 'Illustrative assessment only. No loan is approved or disbursed.',
    };
  }

  const baseLimit = p10WeeklyIncome * 2;
  const bufferBonus = Math.min(bufferBalance, 2000);
  const maximumLimit = Math.round(baseLimit + bufferBonus);
  const suggestedAmount = Math.min(requestedAmount, maximumLimit);

  return {
    status: 'SIMULATED_OFFER',
    maximumLimit,
    suggestedAmount,
    repaymentRate: 0.12,
    weeklyRepaymentExample: Math.round(p10WeeklyIncome * 0.12),
    reason: 'Calculated conservatively from P10 forecast, verified history, and savings buffer.',
    disclaimer: 'Illustrative assessment only. No loan is approved or disbursed.',
  };
}

function matchBenefits({ age, hasBankAccount, isGigWorker }) {
  const numericAge = age !== undefined && age !== null && age !== '' ? Number(age) : null;

  return SCHEME_CATALOG.map((scheme) => {
    const matchedConditions = [];
    const missingInformation = [];
    let ineligible = false;

    if (numericAge === null || !Number.isFinite(numericAge)) {
      missingInformation.push('Age not provided');
    } else if (numericAge < scheme.eligibility.minimum_age || numericAge > scheme.eligibility.maximum_age) {
      ineligible = true;
    } else {
      matchedConditions.push(`Age (${numericAge}) falls within ${scheme.eligibility.minimum_age}–${scheme.eligibility.maximum_age}`);
    }

    if (hasBankAccount === undefined || hasBankAccount === null) {
      missingInformation.push('Bank account availability not confirmed');
    } else if (scheme.eligibility.bank_account_required && !hasBankAccount) {
      ineligible = true;
    } else if (hasBankAccount) {
      matchedConditions.push('Bank account information supplied');
    }

    if (scheme.eligibility.unorganised_or_gig) {
      if (isGigWorker === undefined || isGigWorker === null) {
        missingInformation.push('Gig / unorganised work status not confirmed');
      } else if (!isGigWorker) {
        ineligible = true;
      } else {
        matchedConditions.push('Gig / platform worker profile indicated');
      }
    }

    missingInformation.push('Confirm active enrolment status');

    let eligibilityStatus = 'POTENTIALLY_ELIGIBLE';
    if (ineligible) {
      eligibilityStatus = 'NOT_ELIGIBLE';
    } else if (matchedConditions.length === 0) {
      eligibilityStatus = 'INSUFFICIENT_INFO';
    }

    return {
      scheme_id: scheme.scheme_id,
      name: scheme.name,
      category: scheme.category,
      eligibility_status: eligibilityStatus,
      matched_conditions: matchedConditions,
      missing_information: missingInformation,
      benefits: scheme.benefits,
      source_url: scheme.source_url,
      last_verified: scheme.last_verified,
      requires_human_confirmation: true,
    };
  });
}

function createDecisionReceipt({
  riderId,
  decisionType,
  status,
  reason,
  inputs,
  rulesVersion = RULES_VERSION,
  previousHash = 'GENESIS',
}) {
  const createdAt = new Date().toISOString();
  const payload = {
    riderId,
    decisionType,
    status,
    reason,
    inputs,
    rulesVersion,
    previousHash,
    createdAt,
  };
  const receiptHash = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');

  return {
    ...payload,
    receiptHash,
    authority: 'RULE_ENGINE',
    requiresHumanReview: true,
  };
}

module.exports = {
  RULES_VERSION,
  SCHEME_CATALOG,
  detectIncomeShock,
  calculateBufferContribution,
  calculateBufferStatus,
  evaluateInsuranceEligibility,
  calculateFloatOffer,
  matchBenefits,
  createDecisionReceipt,
};
