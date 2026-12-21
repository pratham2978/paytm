const express = require('express');
const crypto = require('crypto');
const multer = require('multer');
const { z } = require('zod');
const db = require('../config/db');
const env = require('../config/env');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const { getSupabase, isStorageConfigured, STORAGE_BUCKET } = require('../config/supabase');
const { handleVerifiedPayout, getUnifiedKamaiOverview } = require('../services/kamaiOrchestrator');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const profileSchema = z.object({
  full_name: z.string().min(2).max(120).trim(),
  phone: z.string().max(30).optional().nullable(),
  preferred_language: z.string().max(10).optional().default('en'),
  consent_given: z.boolean(),
});

const sourceSchema = z.object({
  platform_name: z.string().min(2).max(60).trim(),
});

const upiImportSchema = z.object({
  transaction_reference: z.string().max(120).optional().nullable(),
  amount: z.coerce.number().positive(),
  transaction_date: z.string().min(4),
  sender_description: z.string().max(240).optional().nullable(),
});

async function ensureRiderRow(user) {
  const existing = await db.query(`SELECT * FROM public.riders WHERE id = $1 LIMIT 1`, [user.id]);
  if (existing.rows[0]) return existing.rows[0];
  const fallbackName = String(user.email || 'Rider').split('@')[0];
  const created = await db.query(
    `INSERT INTO public.riders (id, full_name, preferred_language, consent_given)
     VALUES ($1, $2, 'en', false)
     ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name
     RETURNING *`,
    [user.id, fallbackName]
  );
  return created.rows[0];
}

function getWeekBounds(dateStr) {
  const d = dateStr ? new Date(dateStr) : new Date();
  const base = Number.isNaN(d.getTime()) ? new Date() : d;
  const day = base.getUTCDay();
  const diffToMon = (day + 6) % 7;
  const start = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() - diffToMon));
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  return {
    week_start: start.toISOString().slice(0, 10),
    week_end: end.toISOString().slice(0, 10),
  };
}

async function refreshWeeklyIncome(riderId, payoutDate) {
  const { week_start, week_end } = getWeekBounds(payoutDate);
  const res = await db.query(
    `SELECT status, net_amount
       FROM public.payout_records
      WHERE rider_id = $1
        AND coalesce(payout_date, created_at::date) BETWEEN $2::date AND $3::date`,
    [riderId, week_start, week_end]
  );

  let verifiedIncome = 0;
  let unverifiedIncome = 0;
  let verifiedCount = 0;
  for (const row of res.rows) {
    const amt = Number(row.net_amount || 0);
    if (row.status === 'verified') {
      verifiedIncome += amt;
      verifiedCount += 1;
    } else if (row.status !== 'rejected') {
      unverifiedIncome += amt;
    }
  }

  // Note: payout_date is not necessarily working service date, so active_days stays NULL until service dates exist
  await db.query(
    `INSERT INTO public.weekly_income (
        rider_id, week_start, week_end, verified_income, unverified_income, active_days, verified_payout_count, updated_at
     )
     VALUES ($1, $2, $3, $4, $5, NULL, $6, now())
     ON CONFLICT (rider_id, week_start)
     DO UPDATE SET
       verified_income = EXCLUDED.verified_income,
       unverified_income = EXCLUDED.unverified_income,
       verified_payout_count = EXCLUDED.verified_payout_count,
       updated_at = now()`,
    [riderId, week_start, week_end, verifiedIncome, unverifiedIncome, verifiedCount]
  );
}

router.use(authenticate);

// GET /api/v1/riders/profile
router.get(
  '/riders/profile',
  asyncHandler(async (req, res) => {
    const rider = await ensureRiderRow(req.user);
    return sendSuccess(res, rider);
  })
);

// POST /api/v1/riders/profile
router.post(
  '/riders/profile',
  validate(profileSchema),
  asyncHandler(async (req, res) => {
    const { full_name, phone, preferred_language, consent_given } = req.body;
    const result = await db.query(
      `INSERT INTO public.riders (id, full_name, phone, preferred_language, consent_given, consent_at)
       VALUES ($1, $2, $3, $4, $5, CASE WHEN $5 THEN now() ELSE NULL END)
       ON CONFLICT (id) DO UPDATE SET
         full_name = EXCLUDED.full_name,
         phone = EXCLUDED.phone,
         preferred_language = EXCLUDED.preferred_language,
         consent_given = EXCLUDED.consent_given,
         consent_at = CASE WHEN EXCLUDED.consent_given THEN coalesce(public.riders.consent_at, now()) ELSE NULL END
       RETURNING *`,
      [req.user.id, full_name, phone || null, preferred_language, consent_given]
    );
    return sendSuccess(res, result.rows[0]);
  })
);

// GET /api/v1/income/sources
router.get(
  '/income/sources',
  asyncHandler(async (req, res) => {
    await ensureRiderRow(req.user);
    const result = await db.query(
      `SELECT * FROM public.income_sources WHERE rider_id = $1 ORDER BY created_at DESC`,
      [req.user.id]
    );
    return sendSuccess(res, result.rows);
  })
);

// POST /api/v1/income/sources
router.post(
  '/income/sources',
  validate(sourceSchema),
  asyncHandler(async (req, res) => {
    await ensureRiderRow(req.user);
    const result = await db.query(
      `INSERT INTO public.income_sources (rider_id, platform_name)
       VALUES ($1, $2)
       RETURNING *`,
      [req.user.id, req.body.platform_name.toLowerCase()]
    );
    return sendSuccess(res, result.rows[0], 201);
  })
);

// POST /api/v1/upi/transactions (auto-reconciles any matching unverified payout within ±2 days)
router.post(
  '/upi/transactions',
  validate(upiImportSchema),
  asyncHandler(async (req, res) => {
    await ensureRiderRow(req.user);
    const { transaction_reference, amount, transaction_date, sender_description } = req.body;
    const result = await db.query(
      `INSERT INTO public.upi_transactions (rider_id, transaction_reference, amount, transaction_date, sender_description)
       VALUES ($1, $2, $3, $4::timestamptz, $5)
       RETURNING *`,
      [req.user.id, transaction_reference || null, amount, transaction_date, sender_description || null]
    );
    const tx = result.rows[0];

    let autoReconciled = false;
    let reconciledPayoutId = null;
    let bufferContribution = null;

    const txDate = new Date(tx.transaction_date);
    if (!Number.isNaN(txDate.getTime())) {
      const start = new Date(txDate);
      start.setUTCDate(start.getUTCDate() - 2);
      const end = new Date(txDate);
      end.setUTCDate(end.getUTCDate() + 2);

      const payRes = await db.query(
        `SELECT * FROM public.payout_records
          WHERE rider_id = $1
            AND net_amount = $2
            AND status IN ('extracted', 'needs_review')
            AND coalesce(payout_date, created_at::date) BETWEEN $3::date AND $4::date
          ORDER BY created_at DESC
          LIMIT 1`,
        [req.user.id, tx.amount, start.toISOString().slice(0, 10), end.toISOString().slice(0, 10)]
      );

      if (payRes.rows.length === 1) {
        const payout = payRes.rows[0];
        await db.query(
          `INSERT INTO public.verification_logs (rider_id, payout_record_id, upi_transaction_id, verification_status, reason)
           VALUES ($1, $2, $3, 'matched', 'Auto-reconciled on UPI credit import (±2 days & exact amount match)')`,
          [req.user.id, payout.id, tx.id]
        );
        await db.query(`UPDATE public.payout_records SET status = 'verified' WHERE id = $1`, [payout.id]);
        await db.query(`UPDATE public.payout_uploads SET status = 'verified' WHERE id = $1`, [payout.upload_id]);
        await refreshWeeklyIncome(req.user.id, payout.payout_date);
        const orch = await handleVerifiedPayout({
          riderId: req.user.id,
          payoutId: payout.id,
          netAmount: Number(payout.net_amount),
          platformName: payout.platform_name,
          payoutDate: payout.payout_date,
        }).catch(() => null);
        autoReconciled = true;
        reconciledPayoutId = payout.id;
        bufferContribution = orch?.bufferResult || null;
      }
    }

    return sendSuccess(
      res,
      {
        transaction: tx,
        auto_reconciled: autoReconciled,
        reconciled_payout_id: reconciledPayoutId,
        bufferContribution,
      },
      201
    );
  })
);

// POST /api/v1/payouts/upload
router.post(
  '/payouts/upload',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const rider = await ensureRiderRow(req.user);
    if (!rider.consent_given) {
      throw new AppError('Please provide income data consent before uploading payouts.', 400, 'CONSENT_REQUIRED');
    }
    if (!req.file) {
      throw new AppError('Screenshot file is required.', 400, 'MISSING_FILE');
    }

    const fileHash = crypto.createHash('sha256').update(req.file.buffer).digest('hex');
    const dupRes = await db.query(
      `SELECT id FROM public.payout_uploads WHERE rider_id = $1 AND file_hash = $2 LIMIT 1`,
      [req.user.id, fileHash]
    );
    if (dupRes.rows.length > 0) {
      throw new AppError('Duplicate payout screenshot detected (exact SHA-256 match).', 409, 'DUPLICATE_UPLOAD');
    }

    const platformHint = String(req.body.platform_name || 'swiggy').toLowerCase();
    const safeName = (req.file.originalname || 'payout.png').replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `kamai/${req.user.id}/${Date.now()}-${safeName}`;

    try {
      if (isStorageConfigured()) {
        await getSupabase().storage.from(STORAGE_BUCKET).upload(storagePath, req.file.buffer, {
          contentType: req.file.mimetype || 'image/png',
          upsert: false,
        });
      }
    } catch {
      // Allow local/offline demo flow if storage bucket isn't reachable
    }

    // Call Python OCR service (falls back safely if AI service offline or Tesseract missing)
    let extracted = {
      platform: platformHint,
      payout_date: req.body.payout_date || new Date().toISOString().slice(0, 10),
      gross_amount: req.body.net_amount ? Number(req.body.net_amount) : 0,
      deductions: 0,
      net_amount: req.body.net_amount ? Number(req.body.net_amount) : 0,
      extraction_confidence: 0,
      perceptual_hash: null,
      requires_human_review: true,
    };

    try {
      const form = new FormData();
      form.append('file', new Blob([req.file.buffer], { type: req.file.mimetype || 'image/png' }), safeName);
      form.append('platform_hint', platformHint);
      const aiRes = await fetch(`${env.AI_SERVICE_URL}/internal/kamai/extract-payout`, {
        method: 'POST',
        headers: {
          'x-internal-api-key': env.INTERNAL_API_KEY,
        },
        body: form,
        signal: AbortSignal.timeout(15000),
      });
      const aiJson = aiRes.ok ? await aiRes.json() : null;
      const d = aiJson?.data;
      if (d) {
        extracted = {
          platform: d.platform && d.platform !== 'unknown' ? d.platform : platformHint,
          payout_date: d.payout_date || req.body.payout_date || new Date().toISOString().slice(0, 10),
          gross_amount: d.gross_amount ?? (req.body.net_amount ? Number(req.body.net_amount) : 0),
          deductions: d.deductions ?? 0,
          net_amount: d.net_amount ?? (req.body.net_amount ? Number(req.body.net_amount) : 0),
          extraction_confidence: d.extraction_confidence ?? 0,
          perceptual_hash: d.perceptual_hash || null,
          requires_human_review: Boolean(d.requires_human_review),
        };
      }
    } catch {
      // Safe fallback when AI engine is offline
    }

    const uploadStatus = extracted.net_amount > 0 ? 'extracted' : 'needs_review';
    const upRes = await db.query(
      `INSERT INTO public.payout_uploads (rider_id, storage_path, file_hash, perceptual_hash, status)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [req.user.id, storagePath, fileHash, extracted.perceptual_hash, uploadStatus]
    );
    const uploadRow = upRes.rows[0];

    const recStatus = extracted.requires_human_review || extracted.net_amount <= 0 ? 'needs_review' : 'extracted';
    const recRes = await db.query(
      `INSERT INTO public.payout_records (
          upload_id, rider_id, platform_name, payout_date, gross_amount, deductions, net_amount, extraction_confidence, status
       )
       VALUES ($1, $2, $3, $4::date, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        uploadRow.id,
        req.user.id,
        extracted.platform,
        extracted.payout_date,
        extracted.gross_amount,
        extracted.deductions,
        Math.max(0, Number(extracted.net_amount || 0)),
        extracted.extraction_confidence,
        recStatus,
      ]
    );

    await refreshWeeklyIncome(req.user.id, extracted.payout_date);
    return sendSuccess(res, { upload: uploadRow, record: recRes.rows[0], extracted }, 201);
  })
);

// GET /api/v1/payouts
router.get(
  '/payouts',
  asyncHandler(async (req, res) => {
    const result = await db.query(
      `SELECT pr.*, pu.storage_path, pu.file_hash, pu.status AS upload_status
         FROM public.payout_records pr
         JOIN public.payout_uploads pu ON pu.id = pr.upload_id
        WHERE pr.rider_id = $1
        ORDER BY pr.created_at DESC`,
      [req.user.id]
    );
    return sendSuccess(res, result.rows);
  })
);

// POST /api/v1/payouts/:id/reconcile
router.post(
  '/payouts/:id/reconcile',
  asyncHandler(async (req, res) => {
    const recRes = await db.query(
      `SELECT * FROM public.payout_records WHERE id = $1 AND rider_id = $2 LIMIT 1`,
      [req.params.id, req.user.id]
    );
    const payout = recRes.rows[0];
    if (!payout) {
      throw new AppError('Payout record not found.', 404, 'NOT_FOUND');
    }

    const payoutDate = payout.payout_date ? new Date(payout.payout_date) : null;
    if (!payoutDate || Number.isNaN(payoutDate.getTime())) {
      const logRes = await db.query(
        `INSERT INTO public.verification_logs (rider_id, payout_record_id, verification_status, reason)
         VALUES ($1, $2, 'manual_review', 'Invalid or missing payout date')
         RETURNING *`,
        [req.user.id, payout.id]
      );
      await db.query(`UPDATE public.payout_records SET status = 'needs_review' WHERE id = $1`, [payout.id]);
      return sendSuccess(res, { status: 'manual_review', reason: 'Invalid or missing payout date', log: logRes.rows[0] });
    }

    const start = new Date(payoutDate);
    start.setUTCDate(start.getUTCDate() - 2);
    const end = new Date(payoutDate);
    end.setUTCDate(end.getUTCDate() + 2);

    const txRes = await db.query(
      `SELECT * FROM public.upi_transactions
        WHERE rider_id = $1
          AND amount = $2
          AND transaction_date BETWEEN $3::timestamptz AND $4::timestamptz`,
      [req.user.id, payout.net_amount, start.toISOString(), end.toISOString()]
    );

    let vStatus = 'manual_review';
    let reason = 'No matching UPI credit found within ±2 days';
    let matchedTxId = null;

    if (txRes.rows.length === 1) {
      const tx = txRes.rows[0];
      const usedRes = await db.query(
        `SELECT id FROM public.verification_logs
          WHERE upi_transaction_id = $1 AND verification_status = 'matched'
          LIMIT 1`,
        [tx.id]
      );
      if (usedRes.rows.length > 0) {
        reason = 'UPI transaction already matched to another payout';
      } else {
        vStatus = 'matched';
        matchedTxId = tx.id;
        reason = 'Amount and transaction date matched';
      }
    } else if (txRes.rows.length > 1) {
      reason = 'Multiple matching UPI credits found; manual review required';
    }

    const logRes = await db.query(
      `INSERT INTO public.verification_logs (rider_id, payout_record_id, upi_transaction_id, verification_status, reason)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [req.user.id, payout.id, matchedTxId, vStatus, reason]
    );

    const nextRecordStatus = vStatus === 'matched' ? 'verified' : 'needs_review';
    const nextUploadStatus = vStatus === 'matched' ? 'verified' : 'needs_review';
    await db.query(`UPDATE public.payout_records SET status = $1 WHERE id = $2`, [nextRecordStatus, payout.id]);
    await db.query(`UPDATE public.payout_uploads SET status = $1 WHERE id = $2`, [nextUploadStatus, payout.upload_id]);
    await refreshWeeklyIncome(req.user.id, payout.payout_date);

    let orchestration = null;
    if (vStatus === 'matched' && Number(payout.net_amount) > 0) {
      orchestration = await handleVerifiedPayout({
        riderId: req.user.id,
        payoutId: payout.id,
        netAmount: Number(payout.net_amount),
        platformName: payout.platform_name,
        payoutDate: payout.payout_date,
      }).catch(() => null);
    }

    return sendSuccess(res, {
      status: vStatus,
      reason,
      transaction_id: matchedTxId,
      log: logRes.rows[0],
      bufferContribution: orchestration?.bufferResult || null,
      shockEvaluation: orchestration?.shockEvaluation || null,
    });
  })
);

// GET /api/v1/income/passport
router.get(
  '/income/passport',
  asyncHandler(async (req, res) => {
    const rider = await ensureRiderRow(req.user);
    const [recordsRes, weeklyRes, sourcesRes] = await Promise.all([
      db.query(`SELECT * FROM public.payout_records WHERE rider_id = $1 ORDER BY created_at DESC`, [req.user.id]),
      db.query(`SELECT * FROM public.weekly_income WHERE rider_id = $1 ORDER BY week_start DESC LIMIT 12`, [req.user.id]),
      db.query(`SELECT * FROM public.income_sources WHERE rider_id = $1 ORDER BY created_at DESC`, [req.user.id]),
    ]);

    const byPlatform = {};
    let verifiedTotal = 0;
    let unverifiedTotal = 0;
    for (const r of recordsRes.rows) {
      const amt = Number(r.net_amount || 0);
      const plat = r.platform_name || 'unknown';
      if (!byPlatform[plat]) byPlatform[plat] = { verified: 0, unverified: 0, count: 0 };
      byPlatform[plat].count += 1;
      if (r.status === 'verified') {
        verifiedTotal += amt;
        byPlatform[plat].verified += amt;
      } else if (r.status !== 'rejected') {
        unverifiedTotal += amt;
        byPlatform[plat].unverified += amt;
      }
    }

    return sendSuccess(res, {
      rider,
      summary: {
        verified_income: verifiedTotal,
        unverified_income: unverifiedTotal,
        total_records: recordsRes.rows.length,
        active_days: null, // Service dates not yet extracted from statements
      },
      by_platform: byPlatform,
      weekly_history: weeklyRes.rows,
      sources: sourcesRes.rows,
    });
  })
);

// GET /api/v1/income/forecast
router.get(
  '/income/forecast',
  asyncHandler(async (req, res) => {
    const weeklyRes = await db.query(
      `SELECT verified_income FROM public.weekly_income WHERE rider_id = $1 ORDER BY week_start ASC`,
      [req.user.id]
    );
    const totals = weeklyRes.rows.map((r) => Number(r.verified_income || 0)).filter((v) => v > 0);

    let forecast = {
      p10: 0,
      p50: 0,
      p90: 0,
      model_version: 'insufficient-history-v1',
      is_experimental: true,
    };

    try {
      const aiRes = await fetch(`${env.AI_SERVICE_URL}/internal/kamai/forecast`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-api-key': env.INTERNAL_API_KEY,
        },
        body: JSON.stringify({ weekly_totals: totals }),
        signal: AbortSignal.timeout(10000),
      });
      const aiJson = aiRes.ok ? await aiRes.json() : null;
      if (aiJson?.data) forecast = aiJson.data;
    } catch {
      if (totals.length > 0) {
        const sorted = [...totals].sort((a, b) => a - b);
        forecast = {
          p10: sorted[0],
          p50: sorted[Math.floor(sorted.length / 2)],
          p90: sorted[sorted.length - 1],
          model_version: 'node-empirical-fallback-v1',
          is_experimental: true,
        };
      }
    }

    return sendSuccess(res, forecast);
  })
);

// GET /api/v1/verification/history
router.get(
  '/verification/history',
  asyncHandler(async (req, res) => {
    const result = await db.query(
      `SELECT vl.*, pr.platform_name, pr.net_amount, pr.payout_date
         FROM public.verification_logs vl
         LEFT JOIN public.payout_records pr ON pr.id = vl.payout_record_id
        WHERE vl.rider_id = $1
        ORDER BY vl.created_at DESC`,
      [req.user.id]
    );
    return sendSuccess(res, result.rows);
  })
);

// GET /api/v1/kamai/unified
router.get(
  '/kamai/unified',
  asyncHandler(async (req, res) => {
    await ensureRiderRow(req.user);
    const overview = await getUnifiedKamaiOverview(req.user.id);
    return sendSuccess(res, overview);
  })
);

module.exports = router;
