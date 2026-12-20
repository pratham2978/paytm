const express = require('express');
const { z } = require('zod');
const db = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const {
  RULES_VERSION,
  detectIncomeShock,
  calculateBufferContribution,
  calculateBufferStatus,
  evaluateInsuranceEligibility,
  calculateFloatOffer,
  matchBenefits,
  createDecisionReceipt,
} = require('../services/protectionEngine');

const router = express.Router();

const shockSchema = z.object({
  current_income: z.coerce.number().min(0),
  p50_income: z.coerce.number().positive(),
  p10_income: z.coerce.number().min(0).optional().default(0),
});

const contributionSchema = z.object({
  payout_amount: z.coerce.number().positive(),
  reference_id: z.string().uuid().optional().nullable(),
  description: z.string().max(240).optional().nullable(),
});

const insuranceSchema = z.object({
  current_income: z.coerce.number().min(0),
  p50_income: z.coerce.number().positive(),
  waiting_period_passed: z.boolean().default(false),
  cause_evidence_verified: z.boolean().default(false),
  active_days: z.coerce.number().int().min(0).max(7).default(0),
  shock_id: z.string().uuid().optional().nullable(),
});

const floatSchema = z.object({
  p10_weekly_income: z.coerce.number().min(0),
  verified_weeks: z.coerce.number().int().min(0),
  buffer_balance: z.coerce.number().min(0).optional(),
  requested_amount: z.coerce.number().positive(),
});

const benefitSchema = z.object({
  age: z.coerce.number().int().min(0).max(120).optional().nullable(),
  has_bank_account: z.boolean().optional().nullable(),
  is_gig_worker: z.boolean().optional().nullable(),
});

async function ensureRider(user) {
  const existing = await db.query(`SELECT id FROM public.riders WHERE id = $1 LIMIT 1`, [user.id]);
  if (existing.rows[0]) return;
  const fallbackName = String(user.email || 'Rider').split('@')[0];
  await db.query(
    `INSERT INTO public.riders (id, full_name, preferred_language, consent_given)
     VALUES ($1, $2, 'en', false)
     ON CONFLICT (id) DO NOTHING`,
    [user.id, fallbackName]
  );
}

async function saveDecisionReceipt({ riderId, decisionType, status, reason, inputs }, client = null) {
  const runner = client || db;
  const prevRes = await runner.query(
    `SELECT receipt_hash FROM public.decision_receipts WHERE rider_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [riderId]
  );
  const previousHash = prevRes.rows[0]?.receipt_hash || 'GENESIS';
  const receipt = createDecisionReceipt({
    riderId,
    decisionType,
    status,
    reason,
    inputs,
    rulesVersion: RULES_VERSION,
    previousHash,
  });

  const ins = await runner.query(
    `INSERT INTO public.decision_receipts (rider_id, decision_type, status, reason, inputs, rules_version, receipt_hash)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)
     RETURNING *`,
    [riderId, decisionType, status, reason, JSON.stringify(inputs || {}), RULES_VERSION, receipt.receiptHash]
  );
  return ins.rows[0];
}

async function recordBufferContributionTx({ riderId, payoutAmount, referenceId = null, description = null }) {
  const contribution = calculateBufferContribution(payoutAmount, 0.05);
  return db.withTransaction(async (client) => {
    if (referenceId) {
      const dup = await client.query(
        `SELECT id FROM public.buffer_transactions WHERE rider_id = $1 AND reference_id = $2 LIMIT 1`,
        [riderId, referenceId]
      );
      if (dup.rows.length > 0) {
        return { duplicate: true, contribution: 0 };
      }
    }

    await client.query(
      `INSERT INTO public.savings_buffers (rider_id, balance)
       VALUES ($1, $2)
       ON CONFLICT (rider_id)
       DO UPDATE SET balance = public.savings_buffers.balance + EXCLUDED.balance, updated_at = now()`,
      [riderId, contribution]
    );

    const tx = await client.query(
      `INSERT INTO public.buffer_transactions (rider_id, amount, transaction_type, reference_id, description)
       VALUES ($1, $2, 'CREDIT', $3, $4)
       RETURNING *`,
      [riderId, contribution, referenceId, description || `5% simulated reserve from ₹${payoutAmount} payout`]
    );

    const balRes = await client.query(`SELECT balance FROM public.savings_buffers WHERE rider_id = $1`, [riderId]);
    return {
      duplicate: false,
      contribution,
      balance: Number(balRes.rows[0]?.balance || contribution),
      transaction: tx.rows[0],
    };
  });
}

router.use(authenticate);

// GET /api/v1/protection/overview
router.get(
  '/protection/overview',
  asyncHandler(async (req, res) => {
    await ensureRider(req.user);
    const [bufferRes, shocksRes, insRes, floatRes, receiptsRes] = await Promise.all([
      db.query(`SELECT * FROM public.savings_buffers WHERE rider_id = $1 LIMIT 1`, [req.user.id]),
      db.query(`SELECT * FROM public.income_shocks WHERE rider_id = $1 ORDER BY detected_at DESC LIMIT 5`, [req.user.id]),
      db.query(`SELECT * FROM public.insurance_assessments WHERE rider_id = $1 ORDER BY created_at DESC LIMIT 5`, [req.user.id]),
      db.query(`SELECT * FROM public.float_assessments WHERE rider_id = $1 ORDER BY created_at DESC LIMIT 5`, [req.user.id]),
      db.query(`SELECT * FROM public.decision_receipts WHERE rider_id = $1 ORDER BY created_at DESC LIMIT 10`, [req.user.id]),
    ]);

    const balance = Number(bufferRes.rows[0]?.balance || 0);
    return sendSuccess(res, {
      buffer: calculateBufferStatus({ balance, weeklyEssentialExpenses: 2000 }),
      recent_shocks: shocksRes.rows,
      insurance_assessments: insRes.rows,
      float_assessments: floatRes.rows,
      decision_receipts: receiptsRes.rows,
    });
  })
);

// POST /api/v1/shocks/evaluate
router.post(
  '/shocks/evaluate',
  validate(shockSchema),
  asyncHandler(async (req, res) => {
    await ensureRider(req.user);
    const { current_income, p50_income, p10_income } = req.body;
    const evaluation = detectIncomeShock({
      currentIncome: current_income,
      p50Income: p50_income,
      p10Income: p10_income,
    });

    const ins = await db.query(
      `INSERT INTO public.income_shocks (rider_id, current_income, p50_income, threshold_income, severity, status)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [req.user.id, current_income, p50_income, evaluation.thresholdAmount, evaluation.severity, evaluation.status]
    );

    const receipt = await saveDecisionReceipt({
      riderId: req.user.id,
      decisionType: 'SHOCK_DETECTION',
      status: evaluation.status,
      reason: evaluation.shockDetected
        ? `Current verified income (₹${current_income}) is ${evaluation.dropPercentage}% below P50 (₹${p50_income}), under 60% threshold (₹${evaluation.thresholdAmount}).`
        : `Current income (₹${current_income}) is within normal range (>= 60% of P50).`,
      inputs: { current_income, p50_income, p10_income },
    });

    return sendSuccess(res, { evaluation, shock: ins.rows[0], receipt }, 201);
  })
);

// GET /api/v1/shocks
router.get(
  '/shocks',
  asyncHandler(async (req, res) => {
    const result = await db.query(
      `SELECT * FROM public.income_shocks WHERE rider_id = $1 ORDER BY detected_at DESC`,
      [req.user.id]
    );
    return sendSuccess(res, result.rows);
  })
);

// GET /api/v1/buffer
router.get(
  '/buffer',
  asyncHandler(async (req, res) => {
    await ensureRider(req.user);
    const [bufRes, txRes] = await Promise.all([
      db.query(`SELECT * FROM public.savings_buffers WHERE rider_id = $1 LIMIT 1`, [req.user.id]),
      db.query(`SELECT * FROM public.buffer_transactions WHERE rider_id = $1 ORDER BY created_at DESC LIMIT 20`, [req.user.id]),
    ]);
    const balance = Number(bufRes.rows[0]?.balance || 0);
    return sendSuccess(res, {
      status: calculateBufferStatus({ balance, weeklyEssentialExpenses: 2000 }),
      transactions: txRes.rows,
    });
  })
);

// POST /api/v1/buffer/contributions
router.post(
  '/buffer/contributions',
  validate(contributionSchema),
  asyncHandler(async (req, res) => {
    await ensureRider(req.user);
    const { payout_amount, reference_id, description } = req.body;
    const outcome = await recordBufferContributionTx({
      riderId: req.user.id,
      payoutAmount: payout_amount,
      referenceId: reference_id || null,
      description,
    });
    if (outcome.duplicate) {
      throw new AppError('Buffer contribution already recorded for this payout reference.', 409, 'DUPLICATE_CONTRIBUTION');
    }
    return sendSuccess(res, outcome, 201);
  })
);

// POST /api/v1/insurance/assess
router.post(
  '/insurance/assess',
  validate(insuranceSchema),
  asyncHandler(async (req, res) => {
    await ensureRider(req.user);
    const { current_income, p50_income, waiting_period_passed, cause_evidence_verified, active_days, shock_id } = req.body;
    const result = evaluateInsuranceEligibility({
      currentIncome: current_income,
      p50Income: p50_income,
      waitingPeriodPassed: waiting_period_passed,
      causeEvidenceVerified: cause_evidence_verified,
      activeDays: active_days,
    });

    const ins = await db.query(
      `INSERT INTO public.insurance_assessments (rider_id, shock_id, eligibility_status, checks, human_review_status)
       VALUES ($1, $2, $3, $4::jsonb, 'PENDING')
       RETURNING *`,
      [req.user.id, shock_id || null, result.decision, JSON.stringify(result.checks)]
    );

    const receipt = await saveDecisionReceipt({
      riderId: req.user.id,
      decisionType: 'INSURANCE_ELIGIBILITY',
      status: result.decision,
      reason: result.eligibleForReview
        ? 'All pre-check conditions satisfied; forwarded for licensed insurer / human review.'
        : 'One or more pre-check conditions (income drop, waiting period, cause evidence, or active days) not yet met.',
      inputs: { current_income, p50_income, waiting_period_passed, cause_evidence_verified, active_days },
    });

    return sendSuccess(res, { result, assessment: ins.rows[0], receipt }, 201);
  })
);

// GET /api/v1/insurance/assessments
router.get(
  '/insurance/assessments',
  asyncHandler(async (req, res) => {
    const result = await db.query(
      `SELECT * FROM public.insurance_assessments WHERE rider_id = $1 ORDER BY created_at DESC`,
      [req.user.id]
    );
    return sendSuccess(res, result.rows);
  })
);

// POST /api/v1/float/assess
router.post(
  '/float/assess',
  validate(floatSchema),
  asyncHandler(async (req, res) => {
    await ensureRider(req.user);
    const { p10_weekly_income, verified_weeks, requested_amount } = req.body;
    let bufferBalance = req.body.buffer_balance;
    if (bufferBalance === undefined) {
      const bufRes = await db.query(`SELECT balance FROM public.savings_buffers WHERE rider_id = $1 LIMIT 1`, [req.user.id]);
      bufferBalance = Number(bufRes.rows[0]?.balance || 0);
    }

    const offer = calculateFloatOffer({
      p10WeeklyIncome: p10_weekly_income,
      verifiedWeeks: verified_weeks,
      bufferBalance,
      requestedAmount: requested_amount,
    });

    const ins = await db.query(
      `INSERT INTO public.float_assessments (rider_id, p10_weekly_income, requested_amount, suggested_limit, repayment_rate, status)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [req.user.id, p10_weekly_income, requested_amount, offer.maximumLimit, offer.repaymentRate, offer.status]
    );

    const receipt = await saveDecisionReceipt({
      riderId: req.user.id,
      decisionType: 'KAMAI_FLOAT',
      status: offer.status,
      reason: `${offer.reason} ${offer.disclaimer}`,
      inputs: { p10_weekly_income, verified_weeks, buffer_balance: bufferBalance, requested_amount },
    });

    return sendSuccess(res, { offer, assessment: ins.rows[0], receipt }, 201);
  })
);

// GET /api/v1/float/assessments
router.get(
  '/float/assessments',
  asyncHandler(async (req, res) => {
    const result = await db.query(
      `SELECT * FROM public.float_assessments WHERE rider_id = $1 ORDER BY created_at DESC`,
      [req.user.id]
    );
    return sendSuccess(res, result.rows);
  })
);

// POST /api/v1/benefits/match
router.post(
  '/benefits/match',
  validate(benefitSchema),
  asyncHandler(async (req, res) => {
    await ensureRider(req.user);
    const matches = matchBenefits({
      age: req.body.age,
      hasBankAccount: req.body.has_bank_account,
      isGigWorker: req.body.is_gig_worker,
    });

    for (const m of matches) {
      await db.query(
        `INSERT INTO public.benefit_matches (rider_id, scheme_id, eligibility_status, evidence, source_url, last_verified_at)
         VALUES ($1, $2, $3, $4::jsonb, $5, $6::timestamptz)`,
        [
          req.user.id,
          m.scheme_id,
          m.eligibility_status,
          JSON.stringify({ matched_conditions: m.matched_conditions, missing_information: m.missing_information }),
          m.source_url,
          m.last_verified,
        ]
      );
    }

    const receipt = await saveDecisionReceipt({
      riderId: req.user.id,
      decisionType: 'BENEFIT_FINDER',
      status: 'POTENTIAL_MATCHES_FOUND',
      reason: 'Checked scheme catalog with official source citations; human/portal confirmation required.',
      inputs: req.body,
    });

    return sendSuccess(res, { matches, receipt }, 201);
  })
);

// GET /api/v1/decisions/:id
router.get(
  '/decisions/:id',
  asyncHandler(async (req, res) => {
    const result = await db.query(
      `SELECT * FROM public.decision_receipts WHERE id = $1 AND rider_id = $2 LIMIT 1`,
      [req.params.id, req.user.id]
    );
    if (!result.rows[0]) {
      throw new AppError('Decision receipt not found.', 404, 'NOT_FOUND');
    }
    return sendSuccess(res, result.rows[0]);
  })
);

module.exports = router;
module.exports.recordBufferContributionTx = recordBufferContributionTx;
