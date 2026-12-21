const express = require('express');
const multer = require('multer');
const { z } = require('zod');
const env = require('../config/env');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const { getUnifiedKamaiOverview } = require('../services/kamaiOrchestrator');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

const doctorSchema = z.object({
  question: z.string().min(2).max(1000).trim(),
  language: z.string().max(10).default('hi'),
});

const radarSchema = z.object({
  city: z.string().min(2).max(60).default('Mumbai'),
});

router.use(authenticate);

// POST /api/v1/kamai/ai/money-doctor
router.post(
  '/kamai/ai/money-doctor',
  validate(doctorSchema),
  asyncHandler(async (req, res) => {
    const overview = await getUnifiedKamaiOverview(req.user.id).catch(() => null);
    const verified = overview?.income?.verified_income || 0;
    const unverified = overview?.income?.unverified_income || 0;
    const buffer = overview?.financial_health?.buffer_balance || 0;
    const shock = overview?.financial_health?.latest_shock?.status || 'NORMAL';

    const payload = {
      question: req.body.question,
      language: req.body.language,
      verified_income: verified,
      unverified_income: unverified,
      buffer_balance: buffer,
      p10: 2400,
      p50: 4000,
      p90: 6000,
      shock_status: shock,
    };

    try {
      const aiRes = await fetch(`${env.AI_SERVICE_URL}/internal/kamai/money-doctor`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-api-key': env.INTERNAL_API_KEY,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(12000),
      });
      const aiJson = aiRes.ok ? await aiRes.json() : null;
      if (aiJson?.data) return sendSuccess(res, aiJson.data);
    } catch {
      // Safe fallback when Python AI is offline
    }

    return sendSuccess(res, {
      payments_action: `Verified Paytm UPI earnings: ₹${verified}.`,
      savings_action: `Simulated 5% buffer balance: ₹${buffer}.`,
      insurance_action: 'Use Saathi Voice Claims or check PMSBY in Protection (human review required).',
      credit_action: 'Safe 12% Flex-EMI on P10 (₹2,400) is ≈ ₹288/week (illustrative only).',
      debt_trap_warning: 'Keep weekly instalments below 12% of your lower-end P10 earnings.',
      voice_summary: `You have ₹${verified} verified income and ₹${buffer} in your savings buffer.`,
      source: 'node-fallback',
    });
  })
);

// POST /api/v1/kamai/ai/audit-bill
router.post(
  '/kamai/ai/audit-bill',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const billText = String(req.body?.bill_text || '').trim();
    try {
      const form = new FormData();
      if (req.file) {
        form.append('file', new Blob([req.file.buffer], { type: req.file.mimetype || 'image/png' }), req.file.originalname || 'bill.png');
      }
      form.append('bill_text', billText);

      const aiRes = await fetch(`${env.AI_SERVICE_URL}/internal/kamai/audit-bill`, {
        method: 'POST',
        headers: { 'x-internal-api-key': env.INTERNAL_API_KEY },
        body: form,
        signal: AbortSignal.timeout(12000),
      });
      const aiJson = aiRes.ok ? await aiRes.json() : null;
      if (aiJson?.data) return sendSuccess(res, aiJson.data);
    } catch {
      // Safe fallback
    }

    return sendSuccess(res, {
      extracted_summary: billText || 'Repair bill uploaded (AI engine offline).',
      risk_level: 'MEDIUM',
      flagged_items: ['AI auditor offline — manually compare parts & labour with Continuity Map garages.'],
      advice: 'Compare rates with verified demo garages on the Continuity tab before paying.',
      source: 'node-fallback',
    });
  })
);

// POST /api/v1/kamai/ai/shock-radar
router.post(
  '/kamai/ai/shock-radar',
  validate(radarSchema),
  asyncHandler(async (req, res) => {
    const overview = await getUnifiedKamaiOverview(req.user.id).catch(() => null);
    const buffer = overview?.financial_health?.buffer_balance || 0;

    try {
      const aiRes = await fetch(`${env.AI_SERVICE_URL}/internal/kamai/shock-radar`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-api-key': env.INTERNAL_API_KEY,
        },
        body: JSON.stringify({
          city: req.body.city,
          p10: 2400,
          p50: 4000,
          buffer_balance: buffer,
        }),
        signal: AbortSignal.timeout(10000),
      });
      const aiJson = aiRes.ok ? await aiRes.json() : null;
      if (aiJson?.data) return sendSuccess(res, aiJson.data);
    } catch {
      // Safe fallback
    }

    return sendSuccess(res, {
      city: req.body.city,
      weather_source: 'node-fallback',
      rain_days_next_7d: 1,
      max_rain_mm: 4.0,
      max_temp_c: 33.0,
      shock_risk_level: buffer < 500 ? 'MEDIUM' : 'LOW',
      risk_score: buffer < 500 ? 35 : 15,
      predicted_income_drop_pct: 7.5,
      recommendation: `Keep building your 5% buffer in ${req.body.city}.`,
    });
  })
);

module.exports = router;
