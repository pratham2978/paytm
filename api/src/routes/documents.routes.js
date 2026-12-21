const express = require('express');
const crypto = require('crypto');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { z } = require('zod');
const db = require('../config/db');
const { getSupabase, isStorageConfigured, STORAGE_BUCKET } = require('../config/supabase');
const { authenticate } = require('../middleware/auth');
const { documentUpload } = require('../middleware/upload');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const { canUserAccessClaim, normalizeRole } = require('../utils/access');
const { recordAuditLog } = require('../utils/audit');
const { verifyVehiclePhoto } = require('../services/aiClient');
const { emitClaimEvent } = require('../services/socketService');

const MAX_PHOTO_BYTES = 8 * 1024 * 1024; // 8 MB for image uploads
const PHOTO_DOC_TYPES = new Set(['damage_photo', 'number_plate_photo']);

function mapDecisionToStatus(decision) {
  if (decision === 'ACCEPT_FOR_VERIFICATION') return 'PASSED';
  if (decision === 'RETAKE') return 'FAILED';
  return 'NEEDS_REVIEW';
}

const router = express.Router();

const DOC_TYPES = [
  'rc_book',
  'driving_license',
  'policy_copy',
  'fir',
  'damage_photo',
  'number_plate_photo',
  'repair_estimate',
  'other',
];

const docTypeSchema = z.enum(DOC_TYPES).default('other');

// POST /api/v1/claims/:id/documents
router.post(
  '/claims/:id/documents',
  authenticate,
  documentUpload.single('file'),
  asyncHandler(async (req, res) => {
    const claimRes = await db.query(
      `SELECT id, claim_number, customer_id, assigned_agent_id, vehicle_number
         FROM public.claims WHERE id = $1 LIMIT 1`,
      [req.params.id]
    );
    const claim = claimRes.rows[0];
    if (!claim) {
      throw new AppError('Claim not found.', 404, 'NOT_FOUND');
    }
    if (!canUserAccessClaim(req.user, claim)) {
      throw new AppError('You do not have permission to upload documents to this claim.', 403, 'FORBIDDEN');
    }
    if (!req.file) {
      throw new AppError('No file provided in field "file".', 400, 'FILE_REQUIRED');
    }

    if (req.file.mimetype.startsWith('image/') && req.file.size > MAX_PHOTO_BYTES) {
      throw new AppError('Vehicle images must be 8 MB or smaller.', 400, 'FILE_TOO_LARGE');
    }

    const parsedDocType = docTypeSchema.safeParse(req.body.doc_type || 'other');
    if (!parsedDocType.success) {
      throw new AppError(`Invalid doc_type. Allowed: ${DOC_TYPES.join(', ')}`, 400, 'VALIDATION_ERROR');
    }

    const ext = path.extname(req.file.originalname || '').toLowerCase() || '.bin';
    const storagePath = `claims/${claim.id}/${uuidv4()}${ext}`;
    const checksum = crypto.createHash('sha256').update(req.file.buffer).digest('hex');

    // SHA-256 duplicate detection within the same claim
    const dupRes = await db.query(
      `SELECT id FROM public.claim_documents WHERE claim_id = $1 AND sha256_checksum = $2 LIMIT 1`,
      [claim.id, checksum]
    );
    if (dupRes.rows.length > 0) {
      throw new AppError('This file has already been uploaded for this claim.', 409, 'DUPLICATE_DOCUMENT');
    }

    if (!isStorageConfigured()) {
      throw new AppError('Storage service is not configured.', 503, 'STORAGE_UNAVAILABLE');
    }

    const supabase = getSupabase();
    const { error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(storagePath, req.file.buffer, {
        contentType: req.file.mimetype,
        upsert: false,
      });

    if (uploadError) {
      throw new AppError(`Failed to upload file to private storage: ${uploadError.message}`, 502, 'STORAGE_ERROR');
    }

    let verification = null;
    if (PHOTO_DOC_TYPES.has(parsedDocType.data) && req.file.mimetype.startsWith('image/')) {
      verification = await verifyVehiclePhoto({
        buffer: req.file.buffer,
        mimeType: req.file.mimetype,
        expectedVehicleNumber: claim.vehicle_number,
      });
    }
    const verificationStatus = verification ? mapDecisionToStatus(verification.decision) : 'PENDING';

    const doc = await db.withTransaction(async (client) => {
      const insertRes = await client.query(
        `INSERT INTO public.claim_documents (
            claim_id, uploaded_by, doc_type, original_filename, mime_type,
            file_size_bytes, storage_bucket, storage_path, sha256_checksum, verification_status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id, claim_id, uploaded_by, doc_type, original_filename, mime_type,
                   file_size_bytes, storage_bucket, storage_path, sha256_checksum,
                   verification_status, created_at`,
        [
          claim.id,
          req.user.id,
          parsedDocType.data,
          req.file.originalname,
          req.file.mimetype,
          req.file.size,
          STORAGE_BUCKET,
          storagePath,
          checksum,
          verificationStatus,
        ]
      );

      const savedDoc = insertRes.rows[0];

      if (verification) {
        await client.query(
          `INSERT INTO public.document_checks (
              document_id, check_type, status, confidence, detected_plate, details
           )
           VALUES ($1, 'plate_match', $2, $3, $4, $5::jsonb)`,
          [
            savedDoc.id,
            verificationStatus,
            verification.ocr && verification.ocr.confidence ? verification.ocr.confidence : null,
            (verification.ocr && verification.ocr.plate) || null,
            JSON.stringify(verification),
          ]
        );

        await client.query(
          `INSERT INTO public.ai_runs (claim_id, task_type, model_name, latency_ms, status, metadata)
           VALUES ($1, 'plate_verify', $2, $3, $4, $5::jsonb)`,
          [
            claim.id,
            verification.model_name || 'fallback-human-review',
            verification.latency_ms || 0,
            verification.stub ? 'fallback' : 'ok',
            JSON.stringify({ decision: verification.decision }),
          ]
        );
      }

      await recordAuditLog(
        {
          action: 'DOCUMENT_UPLOADED',
          entityType: 'claim_documents',
          entityId: savedDoc.id,
          claimId: claim.id,
          actorId: req.user.id,
          actorRole: req.user.role,
          payload: {
            doc_type: parsedDocType.data,
            mime_type: req.file.mimetype,
            file_size_bytes: req.file.size,
            sha256_checksum: checksum,
            verification_decision: verification ? verification.decision : null,
          },
        },
        client
      );

      return savedDoc;
    }, req.user);

    emitClaimEvent(claim.id, 'document:uploaded', {
      claim_id: claim.id,
      document_id: doc.id,
      doc_type: doc.doc_type,
      verification_status: doc.verification_status,
      created_at: doc.created_at,
    });

    if (verification) {
      emitClaimEvent(claim.id, 'verification:done', {
        claim_id: claim.id,
        document_id: doc.id,
        decision: verification.decision,
        reason: verification.reason,
        scores: verification.scores,
      });

      if (verification.decision === 'HUMAN_REVIEW') {
        emitClaimEvent(claim.id, 'escalation:new', {
          claim_id: claim.id,
          document_id: doc.id,
          reason: verification.reason,
        });
      }
    }

    return sendSuccess(res, { ...doc, verification }, 201);
  })
);

// GET /api/v1/claims/:id/documents
router.get(
  '/claims/:id/documents',
  authenticate,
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
      throw new AppError('You do not have access to this claim documents.', 403, 'FORBIDDEN');
    }

    const docsRes = await db.query(
      `SELECT id, claim_id, uploaded_by, doc_type, original_filename, mime_type,
              file_size_bytes, verification_status, created_at, updated_at
         FROM public.claim_documents
        WHERE claim_id = $1
        ORDER BY created_at DESC`,
      [req.params.id]
    );
    return sendSuccess(res, docsRes.rows);
  })
);

// GET /api/v1/documents/:id/url - Short-lived signed URL (5 minutes)
router.get(
  '/documents/:id/url',
  authenticate,
  asyncHandler(async (req, res) => {
    const docRes = await db.query(
      `SELECT d.id, d.claim_id, d.storage_bucket, d.storage_path,
              c.customer_id, c.assigned_agent_id
         FROM public.claim_documents d
         JOIN public.claims c ON c.id = d.claim_id
        WHERE d.id = $1
        LIMIT 1`,
      [req.params.id]
    );
    const doc = docRes.rows[0];
    if (!doc) {
      throw new AppError('Document not found.', 404, 'NOT_FOUND');
    }
    if (!canUserAccessClaim(req.user, doc)) {
      throw new AppError('You do not have access to this document.', 403, 'FORBIDDEN');
    }
    if (!isStorageConfigured()) {
      throw new AppError('Storage service is not configured.', 503, 'STORAGE_UNAVAILABLE');
    }

    const expiresIn = 300; // 5 minutes
    const supabase = getSupabase();
    const { data, error } = await supabase.storage
      .from(doc.storage_bucket || STORAGE_BUCKET)
      .createSignedUrl(doc.storage_path, expiresIn);

    if (error || !data) {
      throw new AppError('Could not generate signed URL.', 502, 'STORAGE_ERROR');
    }

    return sendSuccess(res, {
      document_id: doc.id,
      signed_url: data.signedUrl,
      expires_in: expiresIn,
    });
  })
);

// DELETE /api/v1/documents/:id
router.delete(
  '/documents/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const docRes = await db.query(
      `SELECT d.id, d.claim_id, d.uploaded_by, d.storage_bucket, d.storage_path,
              c.customer_id, c.assigned_agent_id, c.status
         FROM public.claim_documents d
         JOIN public.claims c ON c.id = d.claim_id
        WHERE d.id = $1
        LIMIT 1`,
      [req.params.id]
    );
    const doc = docRes.rows[0];
    if (!doc) {
      throw new AppError('Document not found.', 404, 'NOT_FOUND');
    }

    const role = normalizeRole(req.user.role);
    const isOwner = doc.uploaded_by === req.user.id && doc.customer_id === req.user.id;
    if (role !== 'ADMIN' && !isOwner) {
      throw new AppError('You do not have permission to delete this document.', 403, 'FORBIDDEN');
    }
    if (role !== 'ADMIN' && doc.status === 'CLOSED') {
      throw new AppError('Documents cannot be deleted from a closed claim.', 400, 'CLAIM_CLOSED');
    }

    if (isStorageConfigured()) {
      const supabase = getSupabase();
      await supabase.storage.from(doc.storage_bucket || STORAGE_BUCKET).remove([doc.storage_path]);
    }

    await db.withTransaction(async (client) => {
      await client.query(`DELETE FROM public.claim_documents WHERE id = $1`, [doc.id]);
      await recordAuditLog(
        {
          action: 'DOCUMENT_DELETED',
          entityType: 'claim_documents',
          entityId: doc.id,
          claimId: doc.claim_id,
          actorId: req.user.id,
          actorRole: req.user.role,
          payload: { storage_path: doc.storage_path },
        },
        client
      );
    }, req.user);

    return sendSuccess(res, { deleted: true, id: doc.id });
  })
);

module.exports = router;
