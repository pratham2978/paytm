const express = require('express');
const { z } = require('zod');
const db = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const { canUserReviewClaim, normalizeRole } = require('../utils/access');
const { isValidTransition } = require('../utils/workflow');
const { recordAuditLog } = require('../utils/audit');
const { getClaimAuditWithIntegrity } = require('../services/opsService');
const { emitClaimEvent } = require('../services/socketService');

const router = express.Router();

const CLAIM_STATUSES = [
  'SUBMITTED',
  'DOCUMENT_PENDING',
  'SURVEY',
  'VERIFICATION',
  'HUMAN_REVIEW',
  'UNDER_REVIEW',
  'CLOSED',
];

const reviewSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT', 'REQUEST_INFO', 'ESCALATE']),
  rationale: z.string().min(3).max(2000).trim(),
  next_status: z.enum(CLAIM_STATUSES).optional(),
  override_ai_flag: z.boolean().optional().default(false),
  recommended_amount: z.coerce.number().min(0).optional(),
});

const assignSchema = z.object({
  agent_id: z.string().uuid(),
});

router.use(authenticate);
router.use(requireRole('AGENT', 'ADMIN'));

// GET /api/v1/ops/dashboard
router.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const role = normalizeRole(req.user.role);
    const params = role === 'AGENT' ? [req.user.id] : [];
    const whereClause = role === 'AGENT' ? 'WHERE assigned_agent_id = $1' : '';

    const countsRes = await db.query(
      `SELECT status, COUNT(*)::int AS count
         FROM public.claims
         ${whereClause}
        GROUP BY status`,
      params
    );

    const byStatus = {};
    let total = 0;
    for (const row of countsRes.rows) {
      byStatus[row.status] = row.count;
      total += row.count;
    }

    return sendSuccess(res, {
      total_claims: total,
      awaiting_documents: byStatus.DOCUMENT_PENDING || 0,
      awaiting_verification: byStatus.VERIFICATION || 0,
      requiring_human_review: byStatus.HUMAN_REVIEW || 0,
      under_review: byStatus.UNDER_REVIEW || 0,
      closed_claims: byStatus.CLOSED || 0,
      by_status: byStatus,
    });
  })
);

// GET /api/v1/ops/claims
router.get(
  '/claims',
  asyncHandler(async (req, res) => {
    const role = normalizeRole(req.user.role);
    const statusFilter = req.query.status && CLAIM_STATUSES.includes(req.query.status) ? req.query.status : null;

    const conditions = [];
    const params = [];

    if (role === 'AGENT') {
      params.push(req.user.id);
      conditions.push(`c.assigned_agent_id = $${params.length}`);
    }
    if (statusFilter) {
      params.push(statusFilter);
      conditions.push(`c.status = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await db.query(
      `SELECT c.*, cust.full_name AS customer_name, cust.email AS customer_email,
              ag.full_name AS agent_name
         FROM public.claims c
         JOIN public.app_users cust ON cust.id = c.customer_id
         LEFT JOIN public.app_users ag ON ag.id = c.assigned_agent_id
         ${whereClause}
        ORDER BY c.updated_at DESC`,
      params
    );

    return sendSuccess(res, result.rows);
  })
);

// GET /api/v1/ops/claims/:id
router.get(
  '/claims/:id',
  asyncHandler(async (req, res) => {
    const claimRes = await db.query(
      `SELECT c.*, cust.full_name AS customer_name, cust.email AS customer_email,
              ag.full_name AS agent_name, ag.email AS agent_email
         FROM public.claims c
         JOIN public.app_users cust ON cust.id = c.customer_id
         LEFT JOIN public.app_users ag ON ag.id = c.assigned_agent_id
        WHERE c.id = $1
        LIMIT 1`,
      [req.params.id]
    );
    const claim = claimRes.rows[0];
    if (!claim) {
      throw new AppError('Claim not found.', 404, 'NOT_FOUND');
    }
    if (!canUserReviewClaim(req.user, claim)) {
      throw new AppError('You are not assigned to review this claim.', 403, 'FORBIDDEN');
    }

    const [docsRes, reviewsRes, eventsRes] = await Promise.all([
      db.query(
        `SELECT id, doc_type, original_filename, mime_type, file_size_bytes, verification_status, created_at
           FROM public.claim_documents WHERE claim_id = $1 ORDER BY created_at DESC`,
        [claim.id]
      ),
      db.query(
        `SELECT r.*, u.full_name AS reviewer_name
           FROM public.human_reviews r
           JOIN public.app_users u ON u.id = r.reviewer_id
          WHERE r.claim_id = $1
          ORDER BY r.created_at DESC`,
        [claim.id]
      ),
      db.query(
        `SELECT * FROM public.claim_events WHERE claim_id = $1 ORDER BY created_at ASC`,
        [claim.id]
      ),
    ]);

    return sendSuccess(res, {
      claim,
      documents: docsRes.rows,
      reviews: reviewsRes.rows,
      timeline: eventsRes.rows,
    });
  })
);

// POST /api/v1/ops/claims/:id/review
router.post(
  '/claims/:id/review',
  validate(reviewSchema),
  asyncHandler(async (req, res) => {
    const claimRes = await db.query(`SELECT * FROM public.claims WHERE id = $1 LIMIT 1`, [req.params.id]);
    const claim = claimRes.rows[0];
    if (!claim) {
      throw new AppError('Claim not found.', 404, 'NOT_FOUND');
    }
    if (!canUserReviewClaim(req.user, claim)) {
      throw new AppError('You are not authorized to review this claim.', 403, 'FORBIDDEN');
    }

    const { decision, rationale, next_status, override_ai_flag, recommended_amount } = req.body;
    if (next_status && next_status !== claim.status && !isValidTransition(claim.status, next_status)) {
      throw new AppError(
        `Invalid claim status transition: ${claim.status} -> ${next_status}`,
        400,
        'INVALID_TRANSITION'
      );
    }

    const outcome = await db.withTransaction(async (client) => {
      const reviewRes = await client.query(
        `INSERT INTO public.human_reviews (
            claim_id, reviewer_id, decision, rationale, override_ai_flag, recommended_amount
         )
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [
          claim.id,
          req.user.id,
          decision,
          rationale,
          override_ai_flag,
          recommended_amount !== undefined ? recommended_amount : null,
        ]
      );

      let updatedClaim = claim;
      if (next_status && next_status !== claim.status) {
        const upRes = await client.query(
          `UPDATE public.claims SET status = $1 WHERE id = $2 RETURNING *`,
          [next_status, claim.id]
        );
        updatedClaim = upRes.rows[0];
      }

      await recordAuditLog(
        {
          action: 'HUMAN_REVIEW_SUBMITTED',
          entityType: 'human_reviews',
          entityId: reviewRes.rows[0].id,
          claimId: claim.id,
          actorId: req.user.id,
          actorRole: req.user.role,
          payload: {
            decision,
            rationale,
            previous_status: claim.status,
            next_status: updatedClaim.status,
          },
        },
        client
      );

      return { review: reviewRes.rows[0], claim: updatedClaim };
    }, req.user);

    emitClaimEvent(claim.id, 'review:submitted', {
      claim_id: claim.id,
      review_id: outcome.review.id,
      decision: outcome.review.decision,
      created_at: outcome.review.created_at,
    });

    if (outcome.claim.status !== claim.status) {
      emitClaimEvent(claim.id, 'claim:status_changed', {
        claim_id: claim.id,
        from_status: claim.status,
        to_status: outcome.claim.status,
      });
    }

    return sendSuccess(res, outcome, 201);
  })
);

// PATCH /api/v1/ops/claims/:id/assign (ADMIN only)
router.patch(
  '/claims/:id/assign',
  requireRole('ADMIN'),
  validate(assignSchema),
  asyncHandler(async (req, res) => {
    const agentRes = await db.query(
      `SELECT id, full_name, role, is_active FROM public.app_users WHERE id = $1 LIMIT 1`,
      [req.body.agent_id]
    );
    const agent = agentRes.rows[0];
    if (!agent || !agent.is_active || !['agent', 'admin'].includes(String(agent.role).toLowerCase())) {
      throw new AppError('Assigned user must be an active agent or admin.', 400, 'INVALID_AGENT');
    }

    const updated = await db.withTransaction(async (client) => {
      const result = await client.query(
        `UPDATE public.claims SET assigned_agent_id = $1 WHERE id = $2 RETURNING *`,
        [agent.id, req.params.id]
      );
      if (!result.rows[0]) {
        throw new AppError('Claim not found.', 404, 'NOT_FOUND');
      }
      return result.rows[0];
    }, req.user);

    emitClaimEvent(updated.id, 'claim:updated', {
      claim_id: updated.id,
      assigned_agent_id: updated.assigned_agent_id,
    });

    return sendSuccess(res, updated);
  })
);

// GET /api/v1/ops/audit/:claimId - Per-claim audit entries + global chain verification
router.get(
  '/audit/:claimId',
  asyncHandler(async (req, res) => {
    const claimRes = await db.query(
      `SELECT id, customer_id, assigned_agent_id FROM public.claims WHERE id = $1 LIMIT 1`,
      [req.params.claimId]
    );
    const claim = claimRes.rows[0];
    if (!claim) {
      throw new AppError('Claim not found.', 404, 'NOT_FOUND');
    }
    if (!canUserReviewClaim(req.user, claim)) {
      throw new AppError('You are not authorized to view audit logs for this claim.', 403, 'FORBIDDEN');
    }
    const result = await getClaimAuditWithIntegrity(claim.id);
    return sendSuccess(res, result);
  })
);

module.exports = router;
