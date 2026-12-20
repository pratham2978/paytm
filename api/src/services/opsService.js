/**
 * Operations & Human Review Service (Phase 7)
 * Reconciled with the actual Phase 1 Supabase PostgreSQL schema:
 *   app_users, claims, claim_documents, document_checks,
 *   chat_sessions, chat_messages, claim_events, human_reviews,
 *   audit_logs (via public.append_audit_log / public.verify_audit_chain).
 */
const db = require('../config/db');
const { recordAuditLog } = require('../utils/audit');

const VALID_REVIEW_DECISIONS = new Set([
  'REQUEST_MORE_INFO',
  'ACCEPT_DOCUMENT',
  'FORWARD_TO_ADJUSTER',
  'CLOSE_REQUEST',
]);

const DECISION_TO_DB_ENUM = {
  REQUEST_MORE_INFO: 'REQUEST_INFO',
  ACCEPT_DOCUMENT: 'APPROVE',
  FORWARD_TO_ADJUSTER: 'ESCALATE',
  CLOSE_REQUEST: 'REQUEST_INFO',
};

const DECISION_TO_NEXT_STATUS = {
  REQUEST_MORE_INFO: 'DOCUMENT_PENDING',
  ACCEPT_DOCUMENT: 'VERIFICATION',
  FORWARD_TO_ADJUSTER: 'UNDER_REVIEW',
};

function validateReview(decision, remarks) {
  if (!VALID_REVIEW_DECISIONS.has(decision)) {
    const err = new Error('Invalid review decision');
    err.statusCode = 400;
    throw err;
  }
  if (typeof remarks !== 'string' || !remarks.trim()) {
    const err = new Error('Review reason is required');
    err.statusCode = 400;
    throw err;
  }
  if (remarks.trim().length > 2000) {
    const err = new Error('Review reason is too long');
    err.statusCode = 400;
    throw err;
  }
  return remarks.trim();
}

async function getClaimAuditWithIntegrity(claimId) {
  const [entriesRes, verifyRes] = await Promise.all([
    db.query(
      `SELECT id, sequence_no, claim_id, actor_id, actor_role, action,
              entity_type, entity_id, payload, prev_hash, record_hash, created_at
         FROM public.audit_logs
        WHERE claim_id = $1
        ORDER BY sequence_no ASC`,
      [claimId]
    ),
    db.query(`SELECT * FROM public.verify_audit_chain()`),
  ]);

  const row = verifyRes.rows[0] || { is_valid: false, checked_count: 0, message: 'Unavailable' };
  return {
    integrity: {
      ok: Boolean(row.is_valid),
      count: Number(row.checked_count || 0),
      brokenAtId: row.broken_at_id || null,
      message: row.message || '',
    },
    entries: entriesRes.rows,
  };
}

module.exports = {
  VALID_REVIEW_DECISIONS,
  DECISION_TO_DB_ENUM,
  DECISION_TO_NEXT_STATUS,
  validateReview,
  getClaimAuditWithIntegrity,
  recordAuditLog,
};
