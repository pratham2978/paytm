const express = require('express');
const { z } = require('zod');
const db = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const {
  ATTACK_SCENARIOS,
  sha256Hex,
  buildSampleHashChain,
  validateSampleFile,
  runAttackSimulation,
} = require('../services/securityLabEngine');

const router = express.Router();

// In-memory simulated security event log (clearly marked is_simulated: true)
const simulatedEvents = [
  {
    id: 'sim-evt-001',
    timestamp: new Date(Date.now() - 3600 * 1000 * 2).toISOString(),
    category: 'WEB_APP',
    attack_type: 'SQL_INJECTION',
    severity: 'HIGH',
    source: '198.51.100.14 (Simulated)',
    detection_result: 'BLOCKED',
    action_taken: 'Parameterized query prevented injection',
    is_simulated: true,
  },
  {
    id: 'sim-evt-002',
    timestamp: new Date(Date.now() - 3600 * 1000).toISOString(),
    category: 'WEB_APP',
    attack_type: 'IDOR',
    severity: 'HIGH',
    source: 'rider-demo-B (Simulated)',
    detection_result: 'BLOCKED',
    action_taken: '403 Forbidden via ownership + RLS check',
    is_simulated: true,
  },
  {
    id: 'sim-evt-003',
    timestamp: new Date(Date.now() - 1800 * 1000).toISOString(),
    category: 'NETWORK',
    attack_type: 'DOS',
    severity: 'CRITICAL',
    source: '203.0.113.44 (Simulated)',
    detection_result: 'THROTTLED',
    action_taken: '429 Rate Limit applied',
    is_simulated: true,
  },
  {
    id: 'sim-evt-004',
    timestamp: new Date(Date.now() - 900 * 1000).toISOString(),
    category: 'AI_SECURITY',
    attack_type: 'PROMPT_INJECTION',
    severity: 'HIGH',
    source: 'chat-sandbox (Simulated)',
    detection_result: 'BLOCKED',
    action_taken: 'Authority gate & instruction hierarchy enforced',
    is_simulated: true,
  },
];

const simSchema = z.object({
  scenario: z.enum(Object.keys(ATTACK_SCENARIOS)),
  input: z.string().max(1000).optional().default(''),
});

const hashSchema = z.object({
  text: z.string().max(2000),
});

const chainSchema = z.object({
  tamper_index: z.coerce.number().int().min(0).max(2).nullable().optional().default(null),
});

const fileCheckSchema = z.object({
  filename: z.string().min(1).max(200),
  mime_type: z.string().min(1).max(100),
  size_bytes: z.coerce.number().min(0),
});

router.use(authenticate);

// GET /api/v1/security-centre/overview
router.get(
  '/security-centre/overview',
  asyncHandler(async (req, res) => {
    let realAuditCount = 0;
    try {
      const aRes = await db.query(`SELECT COUNT(*)::int AS count FROM public.audit_logs`);
      realAuditCount = aRes.rows[0]?.count || 0;
    } catch {
      realAuditCount = 0;
    }

    const blockedCount = simulatedEvents.filter((e) => e.detection_result !== 'ALLOWED').length;
    return sendSuccess(res, {
      security_score: 94,
      real_audit_events: realAuditCount,
      total_security_events: realAuditCount + simulatedEvents.length,
      detected_simulations: simulatedEvents.length,
      blocked_requests: blockedCount,
      suspicious_activity: simulatedEvents.filter((e) => e.severity === 'HIGH' || e.severity === 'CRITICAL').length,
      modules: [
        { name: 'JWT Auth + bcryptjs', status: 'ACTIVE', mode: 'PRODUCTION_CONTROL' },
        { name: 'Supabase PostgreSQL RLS', status: 'ACTIVE', mode: 'PRODUCTION_CONTROL' },
        { name: 'Helmet CSP & Rate Limiter', status: 'ACTIVE', mode: 'PRODUCTION_CONTROL' },
        { name: 'SHA-256 Audit Hash Chain', status: 'ACTIVE', mode: 'PRODUCTION_CONTROL' },
        { name: 'Attack & Anomaly Lab', status: 'READY', mode: 'CONTROLLED_SIMULATION' },
      ],
      recent_events: simulatedEvents.slice(0, 12),
    });
  })
);

// POST /api/v1/security-centre/simulate
router.post(
  '/security-centre/simulate',
  validate(simSchema),
  asyncHandler(async (req, res) => {
    const outcome = runAttackSimulation(req.body.scenario, req.body.input);
    simulatedEvents.unshift({
      id: `sim-evt-${Date.now()}`,
      timestamp: new Date().toISOString(),
      category: outcome.category,
      attack_type: outcome.scenario,
      severity: outcome.severity,
      source: 'judge-simulator (Simulated)',
      detection_result: outcome.blocked ? 'BLOCKED' : 'ALLOWED',
      action_taken: outcome.systemResponse.slice(0, 90),
      is_simulated: true,
    });
    if (simulatedEvents.length > 50) simulatedEvents.pop();
    return sendSuccess(res, outcome);
  })
);

// POST /api/v1/security-centre/hash
router.post(
  '/security-centre/hash',
  validate(hashSchema),
  asyncHandler(async (req, res) => {
    const input = req.body.text;
    const modified = input.length > 0 ? `${input}!` : '!';
    return sendSuccess(res, {
      input,
      sha256: sha256Hex(input),
      avalanche_sample_input: modified,
      avalanche_sha256: sha256Hex(modified),
    });
  })
);

// POST /api/v1/security-centre/hash-chain
router.post(
  '/security-centre/hash-chain',
  validate(chainSchema),
  asyncHandler(async (req, res) => {
    const result = buildSampleHashChain(req.body.tamper_index);
    return sendSuccess(res, result);
  })
);

// POST /api/v1/security-centre/check-file
router.post(
  '/security-centre/check-file',
  validate(fileCheckSchema),
  asyncHandler(async (req, res) => {
    const result = validateSampleFile({
      filename: req.body.filename,
      mimeType: req.body.mime_type,
      sizeBytes: req.body.size_bytes,
    });
    return sendSuccess(res, result);
  })
);

// GET /api/v1/security-centre/events
router.get(
  '/security-centre/events',
  asyncHandler(async (req, res) => {
    const category = req.query.category ? String(req.query.category).toUpperCase() : null;
    const severity = req.query.severity ? String(req.query.severity).toUpperCase() : null;
    const filtered = simulatedEvents.filter((e) => {
      if (category && e.category !== category && e.attack_type !== category) return false;
      if (severity && e.severity !== severity) return false;
      return true;
    });
    return sendSuccess(res, filtered);
  })
);

module.exports = router;
