const express = require('express');
const { z } = require('zod');
const db = require('../config/db');
const { requireInternalKey } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const { recordAuditLog } = require('../utils/audit');

const router = express.Router();

const documentCheckSchema = z.object({
  document_id: z.string().uuid(),
  check_type: z.enum(['blur', 'brightness', 'ocr', 'plate_match', 'tamper', 'completeness']),
  status: z.enum(['PENDING', 'PASSED', 'FAILED', 'NEEDS_REVIEW']),
  confidence: z.number().min(0).max(1).optional(),
  detected_plate: z.string().max(32).optional(),
  extracted_text: z.string().max(10000).optional(),
  details: z.record(z.any()).optional().default({}),
});

router.use(requireInternalKey);

// POST /api/v1/internal/document-checks - AI engine reports verification results (never approves claims)
router.post(
  '/document-checks',
  validate(documentCheckSchema),
  asyncHandler(async (req, res) => {
    const { document_id, check_type, status, confidence, detected_plate, extracted_text, details } = req.body;

    const inserted = await db.withTransaction(async (client) => {
      const checkRes = await client.query(
        `INSERT INTO public.document_checks (
            document_id, check_type, status, confidence, detected_plate, extracted_text, details
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
         RETURNING *`,
        [
          document_id,
          check_type,
          status,
          confidence !== undefined ? confidence : null,
          detected_plate || null,
          extracted_text || null,
          JSON.stringify(details || {}),
        ]
      );

      await recordAuditLog(
        {
          action: 'DOCUMENT_CHECK_RECORDED',
          entityType: 'document_checks',
          entityId: checkRes.rows[0].id,
          actorRole: 'ai_engine',
          payload: { document_id, check_type, status, confidence },
        },
        client
      );

      return checkRes.rows[0];
    });

    return sendSuccess(res, inserted, 201);
  })
);

module.exports = router;
