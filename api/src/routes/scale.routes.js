const express = require('express');
const db = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const { calculateNetworkMetrics, evaluatePartnerScorecard } = require('../services/scaleEngine');
const { calculateRecoveryHours } = require('./pilot.routes');

const router = express.Router();

router.use(authenticate);

// GET /api/v1/network/cities
router.get(
  '/network/cities',
  asyncHandler(async (req, res) => {
    const result = await db.query(`SELECT * FROM public.rollout_cities ORDER BY stage ASC`);
    return sendSuccess(res, result.rows);
  })
);

// GET /api/v1/income/passport/export — clearly separates verified vs unverified vs estimated
router.get(
  '/income/passport/export',
  asyncHandler(async (req, res) => {
    const [riderRes, recordsRes, weeklyRes] = await Promise.all([
      db.query(`SELECT id, full_name, phone, consent_given FROM public.riders WHERE id = $1 LIMIT 1`, [req.user.id]),
      db.query(`SELECT platform_name, payout_date, gross_amount, deductions, net_amount, status, created_at FROM public.payout_records WHERE rider_id = $1 ORDER BY created_at DESC`, [req.user.id]),
      db.query(`SELECT week_start, week_end, verified_income, unverified_income FROM public.weekly_income WHERE rider_id = $1 ORDER BY week_start DESC`, [req.user.id]),
    ]);

    const verifiedRecords = recordsRes.rows.filter((r) => r.status === 'verified');
    const unverifiedRecords = recordsRes.rows.filter((r) => r.status !== 'verified' && r.status !== 'rejected');
    const verifiedTotal = verifiedRecords.reduce((s, r) => s + Number(r.net_amount || 0), 0);
    const unverifiedTotal = unverifiedRecords.reduce((s, r) => s + Number(r.net_amount || 0), 0);

    return sendSuccess(res, {
      generated_at: new Date().toISOString(),
      rider: riderRes.rows[0] || { id: req.user.id },
      verified_income_total: verifiedTotal,
      unverified_income_total: unverifiedTotal,
      estimated_income_disclaimer: 'Only UPI-reconciled payouts are counted as verified_income_total. Unverified or forecasted figures are never presented as verified.',
      weekly_breakdown: weeklyRes.rows,
      verified_records: verifiedRecords,
      unverified_or_pending_records: unverifiedRecords,
    });
  })
);

// GET /api/v1/network/operations
router.get(
  '/network/operations',
  requireRole('AGENT', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const cityFilter = req.query.city ? String(req.query.city).trim() : null;

    const [
      citiesRes,
      ridersRes,
      partnersRes,
      bookingsRes,
      downtimeRes,
      payoutsRes,
      outcomesRes,
      autoRes,
    ] = await Promise.all([
      db.query(`SELECT * FROM public.rollout_cities ORDER BY stage ASC`),
      db.query(`SELECT COUNT(*)::int AS count FROM public.riders`),
      db.query(
        cityFilter
          ? `SELECT * FROM public.mobility_partners WHERE city = $1 AND active = true`
          : `SELECT * FROM public.mobility_partners WHERE active = true`,
        cityFilter ? [cityFilter] : []
      ),
      db.query(`SELECT b.*, p.city FROM public.mobility_bookings b JOIN public.mobility_partners p ON p.id = b.partner_id`),
      db.query(`SELECT * FROM public.downtime_cases`),
      db.query(`SELECT status FROM public.payout_records`),
      db.query(`SELECT reported_at, returned_to_work_at FROM public.pilot_outcomes`),
      db.query(`SELECT * FROM public.automation_events ORDER BY created_at DESC LIMIT 10`),
    ]);

    const scopedBookings = cityFilter ? bookingsRes.rows.filter((b) => b.city === cityFilter) : bookingsRes.rows;
    const validRequests = scopedBookings.length;
    const acceptedBookings = scopedBookings.filter((b) => ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED'].includes(b.status)).length;
    const completedBookings = scopedBookings.filter((b) => b.status === 'COMPLETED' || b.status === 'CONFIRMED').length;

    const eligibleCases = downtimeRes.rows.length;
    const returnedCases = downtimeRes.rows.filter((d) => d.status === 'BACK_TO_EARNING').length;

    const recoveryHours = outcomesRes.rows
      .map((o) => calculateRecoveryHours(o.reported_at, o.returned_to_work_at))
      .filter((v) => v !== null);
    const totalRecoveryHours = recoveryHours.reduce((a, b) => a + b, 0);

    const submittedRecords = payoutsRes.rows.length;
    const verifiedRecords = payoutsRes.rows.filter((p) => p.status === 'verified').length;

    const metrics = calculateNetworkMetrics({
      validRequests,
      acceptedBookings,
      eligibleCases,
      returnedCases,
      totalRecoveryHours,
      completedRecoveryCases: recoveryHours.length,
      submittedRecords,
      verifiedRecords,
    });

    const partnerScorecards = partnersRes.rows.map((p) => {
      const pBookings = scopedBookings.filter((b) => b.partner_id === p.id);
      const accepted = pBookings.filter((b) => ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED'].includes(b.status)).length;
      const cancelled = pBookings.filter((b) => b.status === 'CANCELLED').length;
      return {
        partner_id: p.id,
        name: p.name,
        city: p.city,
        partner_type: p.partner_type,
        is_demo: p.is_demo,
        ...evaluatePartnerScorecard({
          accepted,
          totalRequests: pBookings.length,
          cancellations: cancelled,
          complaints: 0,
        }),
      };
    });

    return sendSuccess(res, {
      city_filter: cityFilter || 'ALL',
      cities: citiesRes.rows,
      counts: {
        active_riders: ridersRes.rows[0]?.count || 0,
        active_partners: partnersRes.rows.length,
        completed_bookings: completedBookings,
      },
      metrics,
      partner_scorecards: partnerScorecards,
      automation_events: autoRes.rows,
    });
  })
);

// POST /api/v1/network/automation/run (idempotent operational sweep)
router.post(
  '/network/automation/run',
  requireRole('AGENT', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const staleRes = await db.query(
      `SELECT COUNT(*)::int AS count
         FROM public.partner_inventory
        WHERE last_updated_at < now() - interval '24 hours'`
    );
    const staleCount = staleRes.rows[0]?.count || 0;
    const key = `sweep-${new Date().toISOString().slice(0, 16)}`;

    const evRes = await db.query(
      `INSERT INTO public.automation_events (idempotency_key, trigger_type, action_taken, payload)
       VALUES ($1, 'AVAILABILITY_FRESHNESS_CHECK', 'Checked stale partner inventory (>24h)', $2::jsonb)
       ON CONFLICT (idempotency_key) DO UPDATE SET action_taken = EXCLUDED.action_taken
       RETURNING *`,
      [key, JSON.stringify({ stale_inventory_count: staleCount })]
    );

    return sendSuccess(res, { event: evRes.rows[0], stale_inventory_count: staleCount });
  })
);

module.exports = router;
