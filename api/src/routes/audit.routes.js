const express = require('express');
const db = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');

const router = express.Router();

router.use(authenticate);
router.use(requireRole('ADMIN'));

// GET /api/v1/audit - List recent audit log entries
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
    const result = await db.query(
      `SELECT id, sequence_no, actor_id, actor_role, action, entity_type, entity_id,
              claim_id, payload, prev_hash, record_hash, created_at
         FROM public.audit_logs
        ORDER BY sequence_no DESC
        LIMIT $1`,
      [limit]
    );
    return sendSuccess(res, result.rows);
  })
);

// GET /api/v1/audit/verify - Verify SHA-256 hash chain integrity
router.get(
  '/verify',
  asyncHandler(async (req, res) => {
    const result = await db.query(`SELECT * FROM public.verify_audit_chain()`);
    return sendSuccess(res, result.rows[0]);
  })
);

module.exports = router;
