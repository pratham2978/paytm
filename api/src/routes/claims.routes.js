const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const db = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const { canUserAccessClaim, normalizeRole } = require('../utils/access');
const { isValidTransition, requiresHumanAuthority } = require('../utils/workflow');
const { emitClaimEvent } = require('../services/socketService');

const router = express.Router();

const createClaimSchema = z.object({
  policy_number: z.string().min(3).max(64).trim(),
  vehicle_number: z.string().min(4).max(32).trim().transform((v) => v.toUpperCase()),
  vehicle_make: z.string().max(64).optional(),
  vehicle_model: z.string().max(64).optional(),
  incident_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format').optional(),
  incident_location: z.string().max(255).optional(),
  incident_summary: z.string().min(5).max(2000),
  estimated_amount: z.coerce.number().min(0).optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional().default('normal'),
});

const CLAIM_STATUSES = [
  'SUBMITTED',
  'DOCUMENT_PENDING',
  'SURVEY',
  'VERIFICATION',
  'HUMAN_REVIEW',
  'UNDER_REVIEW',
  'CLOSED',
];

const updateClaimSchema = z.object({
  incident_location: z.string().max(255).optional(),
  incident_summary: z.string().min(5).max(2000).optional(),
  estimated_amount: z.coerce.number().min(0).optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
  status: z.enum(CLAIM_STATUSES).optional(),
  reason: z.string().max(500).optional(),
});

function generateClaimNumber() {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SAATHI-${stamp}-${rand}`;
}

router.use(authenticate);

// POST /api/v1/claims - Create claim (CUSTOMER or ADMIN)
router.post(
  '/',
  requireRole('CUSTOMER', 'ADMIN'),
  validate(createClaimSchema),
  asyncHandler(async (req, res) => {
    const claimNumber = generateClaimNumber();
    const {
      policy_number,
      vehicle_number,
      vehicle_make,
      vehicle_model,
      incident_date,
      incident_location,
      incident_summary,
      estimated_amount,
      priority,
    } = req.body;

    const claim = await db.withTransaction(async (client) => {
      const insertResult = await client.query(
        `INSERT INTO public.claims (
            claim_number, customer_id, policy_number, vehicle_number,
            vehicle_make, vehicle_model, incident_date, incident_location,
            incident_summary, estimated_amount, status, priority
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'SUBMITTED', $11)
         RETURNING *`,
        [
          claimNumber,
          req.user.id,
          policy_number,
          vehicle_number,
          vehicle_make || null,
          vehicle_model || null,
          incident_date || null,
          incident_location || null,
          incident_summary,
          estimated_amount !== undefined ? estimated_amount : null,
          priority,
        ]
      );
      return insertResult.rows[0];
    }, req.user);

    return sendSuccess(res, claim, 201);
  })
);

// GET /api/v1/claims - List accessible claims
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const role = normalizeRole(req.user.role);
    let result;

    if (role === 'ADMIN') {
      result = await db.query(`SELECT * FROM public.claims ORDER BY created_at DESC`);
    } else if (role === 'AGENT') {
      result = await db.query(
        `SELECT * FROM public.claims WHERE assigned_agent_id = $1 ORDER BY created_at DESC`,
        [req.user.id]
      );
    } else {
      result = await db.query(
        `SELECT * FROM public.claims WHERE customer_id = $1 ORDER BY created_at DESC`,
        [req.user.id]
      );
    }

    return sendSuccess(res, result.rows);
  })
);

// GET /api/v1/claims/:id - Claim details
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const result = await db.query(`SELECT * FROM public.claims WHERE id = $1 LIMIT 1`, [req.params.id]);
    const claim = result.rows[0];
    if (!claim) {
      throw new AppError('Claim not found.', 404, 'NOT_FOUND');
    }
    if (!canUserAccessClaim(req.user, claim)) {
      throw new AppError('You do not have access to this claim.', 403, 'FORBIDDEN');
    }
    return sendSuccess(res, claim);
  })
);

// GET /api/v1/claims/:id/timeline - Claim lifecycle history
router.get(
  '/:id/timeline',
  asyncHandler(async (req, res) => {
    const claimRes = await db.query(
      `SELECT id, customer_id, assigned_agent_id FROM public.claims WHERE id = $1 LIMIT 1`,
      [req.params.id]
    );
    const claim = claimRes.rows[0];
    if (!claim) {
      throw new AppError('Claim not found.', 404, 'NOT_FOUND');
    }
    if (!canUserAccessClaim(req.user, claim)) {
      throw new AppError('You do not have access to this claim timeline.', 403, 'FORBIDDEN');
    }

    const eventsRes = await db.query(
      `SELECT id, claim_id, actor_id, event_type, from_status, to_status, note, payload, created_at
         FROM public.claim_events
        WHERE claim_id = $1
        ORDER BY created_at ASC`,
      [req.params.id]
    );
    return sendSuccess(res, eventsRes.rows);
  })
);

// PATCH /api/v1/claims/:id - Update permitted details / transition status
router.patch(
  '/:id',
  validate(updateClaimSchema),
  asyncHandler(async (req, res) => {
    const existingRes = await db.query(`SELECT * FROM public.claims WHERE id = $1 LIMIT 1`, [req.params.id]);
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new AppError('Claim not found.', 404, 'NOT_FOUND');
    }
    if (!canUserAccessClaim(req.user, existing)) {
      throw new AppError('You do not have permission to update this claim.', 403, 'FORBIDDEN');
    }

    const role = normalizeRole(req.user.role);
    const { status, incident_location, incident_summary, estimated_amount, priority } = req.body;

    if (status && status !== existing.status) {
      if (role === 'CUSTOMER') {
        throw new AppError('Customers cannot change claim workflow status.', 403, 'FORBIDDEN');
      }
      if (requiresHumanAuthority(status) && !['AGENT', 'ADMIN'].includes(role)) {
        throw new AppError('Human agent or admin authorization is required for this status.', 403, 'FORBIDDEN');
      }
      if (!isValidTransition(existing.status, status)) {
        throw new AppError(
          `Invalid claim status transition: ${existing.status} -> ${status}`,
          400,
          'INVALID_TRANSITION'
        );
      }
    }

    const updated = await db.withTransaction(async (client) => {
      const result = await client.query(
        `UPDATE public.claims
            SET status = COALESCE($1, status),
                incident_location = COALESCE($2, incident_location),
                incident_summary = COALESCE($3, incident_summary),
                estimated_amount = COALESCE($4, estimated_amount),
                priority = COALESCE($5, priority)
          WHERE id = $6
          RETURNING *`,
        [
          status || null,
          incident_location !== undefined ? incident_location : null,
          incident_summary !== undefined ? incident_summary : null,
          estimated_amount !== undefined ? estimated_amount : null,
          priority || null,
          req.params.id,
        ]
      );
      return result.rows[0];
    }, req.user);

    emitClaimEvent(updated.id, 'claim:updated', {
      claim_id: updated.id,
      claim_number: updated.claim_number,
      status: updated.status,
      updated_at: updated.updated_at,
    });

    if (status && status !== existing.status) {
      emitClaimEvent(updated.id, 'claim:status_changed', {
        claim_id: updated.id,
        from_status: existing.status,
        to_status: updated.status,
      });
    }

    return sendSuccess(res, updated);
  })
);

module.exports = router;
