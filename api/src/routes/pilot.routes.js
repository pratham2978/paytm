const express = require('express');
const { z } = require('zod');
const db = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');

const router = express.Router();

const enrollSchema = z.object({
  consent_given: z.boolean(),
  consent_version: z.string().min(2).max(40).default('pilot-v1'),
});

const partnerCreateSchema = z.object({
  business_name: z.string().min(2).max(150).trim(),
  category: z.enum(['RENTAL', 'GARAGE']),
  contact_phone: z.string().max(30).optional().nullable(),
  address: z.string().min(3).max(300).trim(),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
});

const verifyPartnerSchema = z.object({
  verification_status: z.enum(['VERIFIED', 'SUSPENDED', 'PENDING_VERIFICATION']),
});

const availabilitySchema = z.object({
  availability_status: z.enum(['AVAILABLE', 'UNAVAILABLE']),
});

const outcomeSchema = z.object({
  downtime_case_id: z.string().uuid().optional().nullable(),
  reported_at: z.string().optional().nullable(),
  partner_found_at: z.string().optional().nullable(),
  service_started_at: z.string().optional().nullable(),
  returned_to_work_at: z.string().optional().nullable(),
  estimated_income_lost: z.coerce.number().min(0).optional().nullable(),
  actual_service_cost: z.coerce.number().min(0).optional().nullable(),
});

const feedbackSchema = z.object({
  category: z.string().min(2).max(60).trim(),
  rating: z.coerce.number().int().min(1).max(5),
  feedback: z.string().max(1000).optional().nullable(),
});

function calculateRecoveryHours(reportedAt, returnedToWorkAt) {
  if (!reportedAt || !returnedToWorkAt) return null;
  const start = new Date(reportedAt).getTime();
  const end = new Date(returnedToWorkAt).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  return Number(((end - start) / (1000 * 60 * 60)).toFixed(2));
}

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

router.use(authenticate);

// POST /api/v1/pilot/enroll
router.post(
  '/pilot/enroll',
  validate(enrollSchema),
  asyncHandler(async (req, res) => {
    await ensureRider(req.user);
    const { consent_given, consent_version } = req.body;
    const status = consent_given ? 'ACTIVE' : 'WITHDRAWN';

    const result = await db.query(
      `INSERT INTO public.pilot_enrollments (rider_id, consent_given, consent_version, status, withdrawn_at)
       VALUES ($1, $2, $3, $4, CASE WHEN $2 THEN NULL ELSE now() END)
       ON CONFLICT (rider_id)
       DO UPDATE SET
         consent_given = EXCLUDED.consent_given,
         consent_version = EXCLUDED.consent_version,
         status = EXCLUDED.status,
         withdrawn_at = CASE WHEN EXCLUDED.consent_given THEN NULL ELSE now() END
       RETURNING *`,
      [req.user.id, consent_given, consent_version, status]
    );
    return sendSuccess(res, result.rows[0]);
  })
);

// GET /api/v1/pilot/status
router.get(
  '/pilot/status',
  asyncHandler(async (req, res) => {
    await ensureRider(req.user);
    const [enrollRes, feedbackRes, outcomesRes] = await Promise.all([
      db.query(`SELECT * FROM public.pilot_enrollments WHERE rider_id = $1 LIMIT 1`, [req.user.id]),
      db.query(`SELECT * FROM public.pilot_feedback WHERE rider_id = $1 ORDER BY created_at DESC`, [req.user.id]),
      db.query(`SELECT * FROM public.pilot_outcomes WHERE rider_id = $1 ORDER BY created_at DESC`, [req.user.id]),
    ]);
    return sendSuccess(res, {
      enrollment: enrollRes.rows[0] || null,
      feedback: feedbackRes.rows,
      outcomes: outcomesRes.rows,
    });
  })
);

// POST /api/v1/pilot/partners
router.post(
  '/pilot/partners',
  validate(partnerCreateSchema),
  asyncHandler(async (req, res) => {
    const { business_name, category, contact_phone, address, latitude, longitude } = req.body;
    const result = await db.query(
      `INSERT INTO public.pilot_partners (
          business_name, category, contact_phone, address, latitude, longitude,
          verification_status, availability_status
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'PENDING_VERIFICATION', 'UNAVAILABLE')
       RETURNING *`,
      [business_name, category, contact_phone || null, address, latitude ?? null, longitude ?? null]
    );
    return sendSuccess(res, result.rows[0], 201);
  })
);

// GET /api/v1/pilot/partners
router.get(
  '/pilot/partners',
  asyncHandler(async (req, res) => {
    const result = await db.query(`SELECT * FROM public.pilot_partners ORDER BY created_at DESC`);
    return sendSuccess(res, result.rows);
  })
);

// PATCH /api/v1/pilot/partners/:id/verify
router.patch(
  '/pilot/partners/:id/verify',
  requireRole('AGENT', 'ADMIN'),
  validate(verifyPartnerSchema),
  asyncHandler(async (req, res) => {
    const { verification_status } = req.body;
    const result = await db.query(
      `UPDATE public.pilot_partners
          SET verification_status = $1,
              verified_at = CASE WHEN $1 = 'VERIFIED' THEN now() ELSE verified_at END,
              availability_status = CASE WHEN $1 <> 'VERIFIED' THEN 'UNAVAILABLE' ELSE availability_status END
        WHERE id = $2
        RETURNING *`,
      [verification_status, req.params.id]
    );
    if (!result.rows[0]) throw new AppError('Pilot partner not found.', 404, 'NOT_FOUND');
    return sendSuccess(res, result.rows[0]);
  })
);

// PATCH /api/v1/pilot/partners/:id/availability
router.patch(
  '/pilot/partners/:id/availability',
  requireRole('AGENT', 'ADMIN'),
  validate(availabilitySchema),
  asyncHandler(async (req, res) => {
    const existing = await db.query(`SELECT * FROM public.pilot_partners WHERE id = $1 LIMIT 1`, [req.params.id]);
    const partner = existing.rows[0];
    if (!partner) throw new AppError('Pilot partner not found.', 404, 'NOT_FOUND');
    if (req.body.availability_status === 'AVAILABLE' && partner.verification_status !== 'VERIFIED') {
      throw new AppError('Unverified partners cannot be marked AVAILABLE.', 400, 'PARTNER_NOT_VERIFIED');
    }

    const updated = await db.query(
      `UPDATE public.pilot_partners SET availability_status = $1 WHERE id = $2 RETURNING *`,
      [req.body.availability_status, req.params.id]
    );
    return sendSuccess(res, updated.rows[0]);
  })
);

// POST /api/v1/pilot/outcomes
router.post(
  '/pilot/outcomes',
  validate(outcomeSchema),
  asyncHandler(async (req, res) => {
    await ensureRider(req.user);
    const {
      downtime_case_id,
      reported_at,
      partner_found_at,
      service_started_at,
      returned_to_work_at,
      estimated_income_lost,
      actual_service_cost,
    } = req.body;

    if (downtime_case_id) {
      const ownRes = await db.query(
        `SELECT id FROM public.downtime_cases WHERE id = $1 AND rider_id = $2 LIMIT 1`,
        [downtime_case_id, req.user.id]
      );
      if (!ownRes.rows[0]) throw new AppError('Downtime case not found for rider.', 404, 'NOT_FOUND');
    }

    const result = await db.query(
      `INSERT INTO public.pilot_outcomes (
          rider_id, downtime_case_id, reported_at, partner_found_at, service_started_at,
          returned_to_work_at, estimated_income_lost, actual_service_cost
       )
       VALUES ($1, $2, $3::timestamptz, $4::timestamptz, $5::timestamptz, $6::timestamptz, $7, $8)
       RETURNING *`,
      [
        req.user.id,
        downtime_case_id || null,
        reported_at || null,
        partner_found_at || null,
        service_started_at || null,
        returned_to_work_at || null,
        estimated_income_lost ?? null,
        actual_service_cost ?? null,
      ]
    );

    const row = result.rows[0];
    return sendSuccess(
      res,
      {
        outcome: row,
        recovery_hours: calculateRecoveryHours(row.reported_at, row.returned_to_work_at),
      },
      201
    );
  })
);

// POST /api/v1/pilot/feedback
router.post(
  '/pilot/feedback',
  validate(feedbackSchema),
  asyncHandler(async (req, res) => {
    await ensureRider(req.user);
    const { category, rating, feedback } = req.body;
    const result = await db.query(
      `INSERT INTO public.pilot_feedback (rider_id, category, rating, feedback)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [req.user.id, category, rating, feedback || null]
    );
    return sendSuccess(res, result.rows[0], 201);
  })
);

// GET /api/v1/pilot/metrics
router.get(
  '/pilot/metrics',
  asyncHandler(async (req, res) => {
    const [enrollRes, partnerRes, outcomeRes, feedbackRes, bookingRes] = await Promise.all([
      db.query(`SELECT COUNT(*)::int AS count FROM public.pilot_enrollments WHERE status = 'ACTIVE'`),
      db.query(`SELECT COUNT(*)::int AS count FROM public.pilot_partners WHERE verification_status = 'VERIFIED'`),
      db.query(`SELECT reported_at, returned_to_work_at, actual_service_cost FROM public.pilot_outcomes`),
      db.query(`SELECT COUNT(*)::int AS count, AVG(rating)::numeric(4,2) AS avg_rating FROM public.pilot_feedback`),
      db.query(`SELECT COUNT(*)::int AS count FROM public.mobility_bookings WHERE status = 'CONFIRMED'`),
    ]);

    const recoveryHoursList = outcomeRes.rows
      .map((r) => calculateRecoveryHours(r.reported_at, r.returned_to_work_at))
      .filter((v) => v !== null);
    const avgRecoveryHours =
      recoveryHoursList.length > 0
        ? Number((recoveryHoursList.reduce((a, b) => a + b, 0) / recoveryHoursList.length).toFixed(2))
        : null;

    return sendSuccess(res, {
      enrolled_riders: enrollRes.rows[0]?.count || 0,
      verified_partners: partnerRes.rows[0]?.count || 0,
      confirmed_bookings: bookingRes.rows[0]?.count || 0,
      returned_to_work_count: recoveryHoursList.length,
      avg_recovery_hours: avgRecoveryHours,
      feedback_count: feedbackRes.rows[0]?.count || 0,
      avg_rating: feedbackRes.rows[0]?.avg_rating ? Number(feedbackRes.rows[0].avg_rating) : null,
    });
  })
);

module.exports = router;
module.exports.calculateRecoveryHours = calculateRecoveryHours;
