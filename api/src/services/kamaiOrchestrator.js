const db = require('../config/db');
const { recordBufferContributionTx } = require('../routes/protection.routes');
const { detectIncomeShock, createDecisionReceipt, RULES_VERSION } = require('./protectionEngine');

/**
 * Event-driven orchestration when a payout is verified via UPI reconciliation:
 * 1. Idempotent 5% savings buffer contribution
 * 2. Recalculate weekly verified income
 * 3. Run shock detection if a baseline P50 exists
 */
async function handleVerifiedPayout({ riderId, payoutId, netAmount, platformName, payoutDate }) {
  const bufferResult = await recordBufferContributionTx({
    riderId,
    payoutAmount: Number(netAmount),
    referenceId: payoutId,
    description: `5% automatic reserve from verified ${platformName} payout`,
  }).catch(() => null);

  const weeklyRes = await db.query(
    `SELECT verified_income FROM public.weekly_income
      WHERE rider_id = $1
      ORDER BY week_start DESC
      LIMIT 6`,
    [riderId]
  );
  const currentIncome = Number(weeklyRes.rows[0]?.verified_income || netAmount || 0);
  const pastIncomes = weeklyRes.rows.slice(1).map((r) => Number(r.verified_income || 0)).filter((v) => v > 0);
  let shockEvaluation = null;

  if (pastIncomes.length > 0) {
    const sorted = [...pastIncomes].sort((a, b) => a - b);
    const p50 = sorted[Math.floor(sorted.length / 2)];
    const p10 = sorted[0];
    shockEvaluation = detectIncomeShock({ currentIncome, p50Income: p50, p10Income: p10 });

    if (shockEvaluation.shockDetected) {
      await db.query(
        `INSERT INTO public.income_shocks (rider_id, current_income, p50_income, threshold_income, severity, status)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [riderId, currentIncome, p50, shockEvaluation.thresholdAmount, shockEvaluation.severity, shockEvaluation.status]
      );
      const receipt = createDecisionReceipt({
        riderId,
        decisionType: 'AUTO_SHOCK_DETECTION',
        status: shockEvaluation.status,
        reason: `Automatic shock check after ${platformName} payout (${payoutDate || 'recent'}): ₹${currentIncome} vs P50 ₹${p50}.`,
        inputs: { currentIncome, p50, p10 },
        rulesVersion: RULES_VERSION,
      });
      await db.query(
        `INSERT INTO public.decision_receipts (rider_id, decision_type, status, reason, inputs, rules_version, receipt_hash)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)`,
        [riderId, 'AUTO_SHOCK_DETECTION', shockEvaluation.status, receipt.reason, JSON.stringify(receipt.inputs), RULES_VERSION, receipt.receiptHash]
      );
    }
  }

  return { bufferResult, currentIncome, shockEvaluation };
}

async function getUnifiedKamaiOverview(riderId) {
  const [
    recordsRes,
    weeklyRes,
    bufferRes,
    shocksRes,
    insRes,
    floatRes,
    downtimeRes,
    bookingsRes,
    receiptsRes,
  ] = await Promise.all([
    db.query(`SELECT status, net_amount, platform_name FROM public.payout_records WHERE rider_id = $1`, [riderId]),
    db.query(`SELECT * FROM public.weekly_income WHERE rider_id = $1 ORDER BY week_start DESC LIMIT 8`, [riderId]),
    db.query(`SELECT * FROM public.savings_buffers WHERE rider_id = $1 LIMIT 1`, [riderId]),
    db.query(`SELECT * FROM public.income_shocks WHERE rider_id = $1 ORDER BY detected_at DESC LIMIT 3`, [riderId]),
    db.query(`SELECT * FROM public.insurance_assessments WHERE rider_id = $1 ORDER BY created_at DESC LIMIT 3`, [riderId]),
    db.query(`SELECT * FROM public.float_assessments WHERE rider_id = $1 ORDER BY created_at DESC LIMIT 3`, [riderId]),
    db.query(`SELECT * FROM public.downtime_cases WHERE rider_id = $1 ORDER BY created_at DESC LIMIT 3`, [riderId]),
    db.query(
      `SELECT b.*, p.name AS partner_name, p.partner_type
         FROM public.mobility_bookings b
         JOIN public.mobility_partners p ON p.id = b.partner_id
        WHERE b.rider_id = $1
        ORDER BY b.created_at DESC
        LIMIT 3`,
      [riderId]
    ),
    db.query(`SELECT * FROM public.decision_receipts WHERE rider_id = $1 ORDER BY created_at DESC LIMIT 5`, [riderId]),
  ]);

  let verifiedIncome = 0;
  let unverifiedIncome = 0;
  const platforms = new Set();
  for (const r of recordsRes.rows) {
    if (r.platform_name) platforms.add(r.platform_name);
    const amt = Number(r.net_amount || 0);
    if (r.status === 'verified') verifiedIncome += amt;
    else if (r.status !== 'rejected') unverifiedIncome += amt;
  }

  return {
    income: {
      verified_income: verifiedIncome,
      unverified_income: unverifiedIncome,
      platforms: Array.from(platforms),
      latest_week: weeklyRes.rows[0] || null,
    },
    financial_health: {
      buffer_balance: Number(bufferRes.rows[0]?.balance || 0),
      latest_shock: shocksRes.rows[0] || null,
    },
    protection: {
      latest_insurance_assessment: insRes.rows[0] || null,
    },
    credit: {
      latest_float_assessment: floatRes.rows[0] || null,
    },
    mobility: {
      active_booking: bookingsRes.rows[0] || null,
    },
    recovery: {
      latest_downtime_case: downtimeRes.rows[0] || null,
    },
    recent_receipts: receiptsRes.rows,
  };
}

module.exports = {
  handleVerifiedPayout,
  getUnifiedKamaiOverview,
};
