const express = require('express');
const { z } = require('zod');
const db = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const {
  VALID_ISSUES,
  VALID_BOOKING_TYPES,
  RECOVERY_STAGES,
  createDowntimeCasePayload,
  calculateDistanceKm,
  rankPartners,
  updateRecoveryStatus,
} = require('../services/continuityEngine');

const router = express.Router();

const downtimeSchema = z.object({
  vehicle_type: z.string().min(2).max(40).default('TWO_WHEELER'),
  issue_type: z.enum(VALID_ISSUES),
  description: z.string().min(3).max(1000).trim(),
  latitude: z.coerce.number().min(-90).max(90).default(19.2403),
  longitude: z.coerce.number().min(-180).max(180).default(73.1305),
  needs_temporary_vehicle: z.boolean().default(true),
});

const bookingSchema = z.object({
  partner_id: z.string().uuid(),
  service_id: z.string().uuid().optional().nullable(),
  downtime_case_id: z.string().uuid().optional().nullable(),
  booking_type: z.enum(VALID_BOOKING_TYPES),
  days: z.coerce.number().int().min(1).max(30).default(2),
});

const bookingStatusSchema = z.object({
  status: z.enum(['REQUESTED', 'PARTNER_ACCEPTED', 'PAYMENT_PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']),
});

const paymentInitSchema = z.object({
  booking_id: z.string().uuid(),
});

const recoveryEventSchema = z.object({
  next_status: z.enum(RECOVERY_STAGES),
  notes: z.string().max(500).optional().nullable(),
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

router.use(authenticate);

// POST /api/v1/downtime
router.post(
  '/downtime',
  validate(downtimeSchema),
  asyncHandler(async (req, res) => {
    await ensureRider(req.user);
    const payload = createDowntimeCasePayload({
      riderId: req.user.id,
      vehicleType: req.body.vehicle_type,
      issueType: req.body.issue_type,
      description: req.body.description,
      latitude: req.body.latitude,
      longitude: req.body.longitude,
      needsTemporaryVehicle: req.body.needs_temporary_vehicle,
    });

    const created = await db.withTransaction(async (client) => {
      const ins = await client.query(
        `INSERT INTO public.downtime_cases (
            rider_id, vehicle_type, issue_type, description, latitude, longitude, needs_temporary_vehicle, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'REPORTED')
         RETURNING *`,
        [
          req.user.id,
          payload.vehicleType,
          payload.issueType,
          payload.description,
          payload.location.latitude,
          payload.location.longitude,
          payload.needsTemporaryVehicle,
        ]
      );
      await client.query(
        `INSERT INTO public.recovery_events (downtime_case_id, rider_id, status, notes, updated_by)
         VALUES ($1, $2, 'REPORTED', $3, 'rider')`,
        [ins.rows[0].id, req.user.id, payload.description]
      );
      return ins.rows[0];
    });

    return sendSuccess(res, created, 201);
  })
);

// GET /api/v1/downtime
router.get(
  '/downtime',
  asyncHandler(async (req, res) => {
    const result = await db.query(
      `SELECT * FROM public.downtime_cases WHERE rider_id = $1 ORDER BY created_at DESC`,
      [req.user.id]
    );
    return sendSuccess(res, result.rows);
  })
);

// GET /api/v1/partners/nearby
router.get(
  '/partners/nearby',
  asyncHandler(async (req, res) => {
    const lat = Number(req.query.lat ?? 19.2403);
    const lon = Number(req.query.lon ?? 73.1305);
    const maxDistance = Number(req.query.max_distance_km ?? 50);
    const maxPrice = Number(req.query.max_price ?? 100000);
    const partnerType = req.query.partner_type ? String(req.query.partner_type).toUpperCase() : null;
    const vehicleType = req.query.vehicle_type ? String(req.query.vehicle_type).toUpperCase() : null;

    const result = await db.query(
      `SELECT p.*, s.id AS service_id, s.service_type, s.vehicle_type, s.price, s.price_unit,
              s.deposit, s.estimated_duration_hours, s.delivery_available,
              i.available_units, i.availability_status, i.last_updated_at
         FROM public.mobility_partners p
         JOIN public.partner_services s ON s.partner_id = p.id AND s.active = true
         JOIN public.partner_inventory i ON i.service_id = s.id
        WHERE p.active = true`
    );

    const riderLoc = { latitude: lat, longitude: lon };
    const filtered = result.rows
      .map((row) => ({
        ...row,
        price_per_day: Number(row.price || 0),
        distanceKm: calculateDistanceKm(riderLoc, { latitude: row.latitude, longitude: row.longitude }),
      }))
      .filter((row) => {
        if (partnerType && row.partner_type !== partnerType) return false;
        if (vehicleType && row.vehicle_type !== vehicleType) return false;
        if (row.distanceKm > maxDistance) return false;
        if (row.price_per_day > maxPrice) return false;
        return true;
      });

    const ranked = rankPartners(filtered);
    return sendSuccess(res, {
      origin: riderLoc,
      is_demo_dataset: true,
      partners: ranked.slice(0, 60),
    });
  })
);

// GET /api/v1/partners/:id
router.get(
  '/partners/:id',
  asyncHandler(async (req, res) => {
    const partnerRes = await db.query(`SELECT * FROM public.mobility_partners WHERE id = $1 LIMIT 1`, [req.params.id]);
    if (!partnerRes.rows[0]) throw new AppError('Partner not found.', 404, 'NOT_FOUND');
    const servicesRes = await db.query(
      `SELECT s.*, i.available_units, i.availability_status, i.last_updated_at
         FROM public.partner_services s
         LEFT JOIN public.partner_inventory i ON i.service_id = s.id
        WHERE s.partner_id = $1`,
      [req.params.id]
    );
    return sendSuccess(res, { partner: partnerRes.rows[0], services: servicesRes.rows });
  })
);

// GET /api/v1/partners/:id/availability
router.get(
  '/partners/:id/availability',
  asyncHandler(async (req, res) => {
    const invRes = await db.query(
      `SELECT * FROM public.partner_inventory WHERE partner_id = $1`,
      [req.params.id]
    );
    return sendSuccess(res, invRes.rows);
  })
);

// POST /api/v1/bookings (atomic inventory reservation; server calculates price)
router.post(
  '/bookings',
  validate(bookingSchema),
  asyncHandler(async (req, res) => {
    await ensureRider(req.user);
    const { partner_id, service_id, downtime_case_id, booking_type, days } = req.body;

    const booking = await db.withTransaction(async (client) => {
      const invRes = await client.query(
        `SELECT i.id AS inv_id, i.available_units, s.id AS service_id, s.price, s.price_unit, p.verified
           FROM public.partner_inventory i
           JOIN public.partner_services s ON s.id = i.service_id
           JOIN public.mobility_partners p ON p.id = i.partner_id
          WHERE i.partner_id = $1
            AND ($2::uuid IS NULL OR i.service_id = $2::uuid)
          ORDER BY i.available_units DESC
          LIMIT 1
          FOR UPDATE OF i`,
        [partner_id, service_id || null]
      );

      const row = invRes.rows[0];
      if (!row) throw new AppError('Partner service inventory not found.', 404, 'NOT_FOUND');
      if (!row.verified) throw new AppError('Partner is not verified.', 400, 'PARTNER_UNVERIFIED');
      if (row.available_units <= 0) {
        throw new AppError('No available units at this partner right now.', 409, 'UNAVAILABLE');
      }

      await client.query(
        `UPDATE public.partner_inventory
            SET available_units = available_units - 1,
                availability_status = CASE WHEN available_units - 1 <= 0 THEN 'UNAVAILABLE' ELSE 'AVAILABLE' END,
                last_updated_at = now()
          WHERE id = $1`,
        [row.inv_id]
      );

      const estimatedCost = row.price_unit === 'DAY' ? Number(row.price) * days : Number(row.price);
      const bkRes = await client.query(
        `INSERT INTO public.mobility_bookings (
            rider_id, partner_id, service_id, downtime_case_id, booking_type, estimated_cost, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, 'REQUESTED')
         RETURNING *`,
        [req.user.id, partner_id, row.service_id, downtime_case_id || null, booking_type, estimatedCost]
      );

      if (downtime_case_id) {
        const dcRes = await client.query(`SELECT status FROM public.downtime_cases WHERE id = $1 AND rider_id = $2`, [
          downtime_case_id,
          req.user.id,
        ]);
        if (dcRes.rows[0]?.status === 'REPORTED') {
          await client.query(`UPDATE public.downtime_cases SET status = 'PARTNER_SELECTED' WHERE id = $1`, [
            downtime_case_id,
          ]);
          await client.query(
            `INSERT INTO public.recovery_events (downtime_case_id, rider_id, status, notes, updated_by)
             VALUES ($1, $2, 'PARTNER_SELECTED', 'Partner booking requested', 'system')`,
            [downtime_case_id, req.user.id]
          );
        }
      }

      return bkRes.rows[0];
    });

    return sendSuccess(res, booking, 201);
  })
);

// GET /api/v1/bookings
router.get(
  '/bookings',
  asyncHandler(async (req, res) => {
    const result = await db.query(
      `SELECT b.*, p.name AS partner_name, p.partner_type, p.address
         FROM public.mobility_bookings b
         JOIN public.mobility_partners p ON p.id = b.partner_id
        WHERE b.rider_id = $1
        ORDER BY b.created_at DESC`,
      [req.user.id]
    );
    return sendSuccess(res, result.rows);
  })
);

// PATCH /api/v1/bookings/:id/status
router.patch(
  '/bookings/:id/status',
  validate(bookingStatusSchema),
  asyncHandler(async (req, res) => {
    const result = await db.query(
      `UPDATE public.mobility_bookings
          SET status = $1
        WHERE id = $2 AND rider_id = $3
        RETURNING *`,
      [req.body.status, req.params.id, req.user.id]
    );
    if (!result.rows[0]) throw new AppError('Booking not found.', 404, 'NOT_FOUND');
    return sendSuccess(res, result.rows[0]);
  })
);

// POST /api/v1/payments/initiate (Simulated Paytm UPI payment)
router.post(
  '/payments/initiate',
  validate(paymentInitSchema),
  asyncHandler(async (req, res) => {
    const bkRes = await db.query(
      `SELECT * FROM public.mobility_bookings WHERE id = $1 AND rider_id = $2 LIMIT 1`,
      [req.body.booking_id, req.user.id]
    );
    const booking = bkRes.rows[0];
    if (!booking) throw new AppError('Booking not found.', 404, 'NOT_FOUND');

    const payRes = await db.query(
      `INSERT INTO public.mobility_payments (booking_id, rider_id, amount, payment_method, payment_status)
       VALUES ($1, $2, $3, 'UPI', 'SIMULATED')
       RETURNING *`,
      [booking.id, req.user.id, Number(booking.estimated_cost || 0)]
    );

    await db.query(`UPDATE public.mobility_bookings SET status = 'CONFIRMED' WHERE id = $1`, [booking.id]);

    return sendSuccess(
      res,
      {
        payment: payRes.rows[0],
        booking_status: 'CONFIRMED',
        disclaimer: 'Simulated Paytm UPI payment for hackathon demo. No real money transferred.',
      },
      201
    );
  })
);

// POST /api/v1/payments/webhook
router.post(
  '/payments/webhook',
  asyncHandler(async (req, res) => {
    const { booking_id, provider_reference } = req.body || {};
    if (!booking_id) throw new AppError('booking_id is required.', 400, 'VALIDATION_ERROR');
    await db.query(
      `UPDATE public.mobility_payments
          SET provider_reference = $1
        WHERE booking_id = $2 AND rider_id = $3`,
      [provider_reference || `SIM-REF-${Date.now()}`, booking_id, req.user.id]
    );
    return sendSuccess(res, { acknowledged: true });
  })
);

// GET /api/v1/recovery/:caseId
router.get(
  '/recovery/:caseId',
  asyncHandler(async (req, res) => {
    const caseRes = await db.query(
      `SELECT * FROM public.downtime_cases WHERE id = $1 AND rider_id = $2 LIMIT 1`,
      [req.params.caseId, req.user.id]
    );
    if (!caseRes.rows[0]) throw new AppError('Downtime case not found.', 404, 'NOT_FOUND');

    const eventsRes = await db.query(
      `SELECT * FROM public.recovery_events WHERE downtime_case_id = $1 ORDER BY created_at ASC`,
      [req.params.caseId]
    );
    return sendSuccess(res, { downtime_case: caseRes.rows[0], events: eventsRes.rows });
  })
);

// POST /api/v1/recovery/:caseId/events
router.post(
  '/recovery/:caseId/events',
  validate(recoveryEventSchema),
  asyncHandler(async (req, res) => {
    const caseRes = await db.query(
      `SELECT * FROM public.downtime_cases WHERE id = $1 AND rider_id = $2 LIMIT 1`,
      [req.params.caseId, req.user.id]
    );
    const downtimeCase = caseRes.rows[0];
    if (!downtimeCase) throw new AppError('Downtime case not found.', 404, 'NOT_FOUND');

    try {
      updateRecoveryStatus(downtimeCase.status, req.body.next_status);
    } catch (err) {
      throw new AppError(err.message, 400, 'INVALID_TRANSITION');
    }

    await db.query(`UPDATE public.downtime_cases SET status = $1 WHERE id = $2`, [
      req.body.next_status,
      downtimeCase.id,
    ]);
    const evRes = await db.query(
      `INSERT INTO public.recovery_events (downtime_case_id, rider_id, status, notes, updated_by)
       VALUES ($1, $2, $3, $4, 'rider')
       RETURNING *`,
      [downtimeCase.id, req.user.id, req.body.next_status, req.body.notes || null]
    );

    return sendSuccess(res, { status: req.body.next_status, event: evRes.rows[0] }, 201);
  })
);

module.exports = router;
