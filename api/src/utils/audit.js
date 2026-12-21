const db = require('../config/db');

/**
 * Append a tamper-evident SHA-256 hash-chained audit entry using Phase 1's
 * public.append_audit_log() database function.
 */
async function recordAuditLog(
  { action, entityType, entityId = null, claimId = null, payload = {}, actorId = null, actorRole = null },
  client = null
) {
  const runner = client || db;
  const result = await runner.query(
    `SELECT * FROM public.append_audit_log($1, $2, $3, $4, $5::jsonb, $6, $7)`,
    [
      action,
      entityType,
      entityId,
      claimId,
      JSON.stringify(payload || {}),
      actorId,
      actorRole ? String(actorRole).toLowerCase() : null,
    ]
  );
  return result.rows[0] || null;
}

module.exports = {
  recordAuditLog,
};
