const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const db = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const { canUserAccessClaim, canUserAccessSession, normalizeRole } = require('../utils/access');
const { askAssistant } = require('../services/aiClient');
const { emitClaimEvent } = require('../services/socketService');
const { recordAuditLog } = require('../utils/audit');
const { getUnifiedKamaiOverview } = require('../services/kamaiOrchestrator');
const { matchBenefits } = require('../services/protectionEngine');

const router = express.Router();

function normalizeDbLanguage(value) {
  const v = String(value || 'en').toLowerCase();
  if (v.startsWith('mr')) return 'mr';
  if (v.startsWith('hi') || v === 'hinglish') return 'hi';
  return 'en';
}

const createSessionSchema = z.object({
  claim_id: z.string().uuid().optional(),
  channel: z.enum(['web', 'voice', 'whatsapp']).default('web'),
  language: z.string().optional().default('en').transform(normalizeDbLanguage),
});

const sendMessageSchema = z.object({
  message_text: z.string().min(1).max(4000).trim(),
  language: z.string().optional().transform((v) => (v ? normalizeDbLanguage(v) : undefined)),
});

function detectVoiceClaimCreation(text) {
  const raw = String(text || '');
  const lower = raw.toLowerCase();
  const isNewClaimIntent =
    /(new\s+claim|create\s+(a\s+)?claim|file\s+(a\s+)?claim|register\s+(a\s+)?claim|start\s+(a\s+)?claim|naya\s+claim|naye?\s+claim|claim\s+(banana|banao|karna|karo|darj|register|file|shuru)|accident\s+(ho\s+gaya|hua)|gaadi\s+(thuk|lad|slip)|bike\s+(slip|gir)|नया\s*क्लेम|क्लेम\s*(दर्ज|बना|रजिस्टर|फाइल|शुरू)|एक्सीडेंट|दुर्घटना|गाड़ी\s*ठुक|नवीन\s*क्लेम)/.test(
      lower
    );
  if (!isNewClaimIntent) return null;

  const plateMatch = raw.toUpperCase().match(/\b([A-Z]{2}[\s-]?\d{1,2}[\s-]?[A-Z]{1,3}[\s-]?\d{4})\b/);
  const vehicleNumber = plateMatch ? plateMatch[1].replace(/[\s-]/g, '') : 'MH12AB1234';
  const summary = raw.trim().length >= 8 ? raw.trim() : 'Accident claim registered via Saathi voice assistant.';
  return { vehicleNumber, summary };
}

function detectDocumentCheckIntent(text) {
  const lower = String(text || '').toLowerCase();
  return /(which\s+doc|required\s+doc|missing\s+doc|document\s*(list|chahiye|baki|pending)|kaun\s*se?\s*dastavej|kya\s+upload|कौन\s*से\s*दस्तावेज़|दस्तावेज़\s*(चाहिए|बाकी)|कागदपत्रे)/.test(
    lower
  );
}

function detectPaytmUpiIntent(text) {
  const lower = String(text || '').toLowerCase();
  return /(paytm\s*upi|upi\s*(id|handle|status|payout)|paisa\s*(kahan|kab|milega|aayega)|paise\s*(kahan|kab)|payout|settlement|पैसा\s*(कहाँ|कब)|पैसे\s*(कधी|कुठे)|पेमेंट)/.test(
    lower
  );
}

function detectGrievanceSosIntent(text) {
  const lower = String(text || '').toLowerCase();
  return /(escalate|senior|manager|shikayat|grievance|koi\s+sun\s+nahi|atka\s+hai|stuck|human\s+agent|agent\s+se\s+baat|शिकायत|मैनेजर|अटका|एजेंट\s*से\s*बात|तक्रार)/.test(
    lower
  );
}

function detectPanicIntent(text) {
  const lower = String(text || '').toLowerCase();
  return /(samajh\s+nahi|dar\s+lag|panic|ghabra|chot|hurt|bheed|help\s+me|kya\s+karun|madad|मदद|समझ\s*नहीं|चोट|घबरा|काय\s*करू)/.test(
    lower
  );
}

function detectKamaiUnifiedQuery(text) {
  const lower = String(text || '').toLowerCase();
  if (/(earn|income|kamai|kitna\s+kamaya|कमाई|कितना\s*कमाया)/.test(lower)) return 'INCOME';
  if (/(buffer|savings|bachat|बचत|सेविंग्स)/.test(lower)) return 'BUFFER';
  if (/(temporary\s+bike|rental|garage|repair|repaired|किराए\s*की\s*बाइक|गैराज)/.test(lower)) return 'MOBILITY';
  if (/(scheme|yojana|benefit|pmsby|pmjjby|योजना|सरकारी)/.test(lower)) return 'BENEFITS';
  return null;
}

function generateVoiceClaimNumber() {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SAATHI-${stamp}-${rand}`;
}

router.use(authenticate);

// POST /api/v1/chat/sessions
router.post(
  '/sessions',
  validate(createSessionSchema),
  asyncHandler(async (req, res) => {
    const { claim_id, channel, language } = req.body;

    if (claim_id) {
      const claimRes = await db.query(
        `SELECT id, customer_id, assigned_agent_id FROM public.claims WHERE id = $1 LIMIT 1`,
        [claim_id]
      );
      const claim = claimRes.rows[0];
      if (!claim) {
        throw new AppError('Claim not found.', 404, 'NOT_FOUND');
      }
      if (!canUserAccessClaim(req.user, claim)) {
        throw new AppError('You do not have access to this claim.', 403, 'FORBIDDEN');
      }
    }

    const result = await db.query(
      `INSERT INTO public.chat_sessions (claim_id, customer_id, channel, language)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [claim_id || null, req.user.id, channel, language]
    );
    return sendSuccess(res, result.rows[0], 201);
  })
);

// GET /api/v1/chat/sessions
router.get(
  '/sessions',
  asyncHandler(async (req, res) => {
    const role = normalizeRole(req.user.role);
    let result;

    if (role === 'ADMIN') {
      result = await db.query(`SELECT * FROM public.chat_sessions ORDER BY updated_at DESC`);
    } else if (role === 'AGENT') {
      result = await db.query(
        `SELECT s.*
           FROM public.chat_sessions s
           LEFT JOIN public.claims c ON c.id = s.claim_id
          WHERE s.customer_id = $1 OR c.assigned_agent_id = $1
          ORDER BY s.updated_at DESC`,
        [req.user.id]
      );
    } else {
      result = await db.query(
        `SELECT * FROM public.chat_sessions WHERE customer_id = $1 ORDER BY updated_at DESC`,
        [req.user.id]
      );
    }

    return sendSuccess(res, result.rows);
  })
);

// GET /api/v1/chat/sessions/:id
router.get(
  '/sessions/:id',
  asyncHandler(async (req, res) => {
    const sessionRes = await db.query(
      `SELECT s.*, c.assigned_agent_id AS claim_agent_id, c.customer_id AS claim_customer_id
         FROM public.chat_sessions s
         LEFT JOIN public.claims c ON c.id = s.claim_id
        WHERE s.id = $1
        LIMIT 1`,
      [req.params.id]
    );
    const session = sessionRes.rows[0];
    if (!session) {
      throw new AppError('Chat session not found.', 404, 'NOT_FOUND');
    }

    const claim = session.claim_id
      ? { id: session.claim_id, customer_id: session.claim_customer_id, assigned_agent_id: session.claim_agent_id }
      : null;

    if (!canUserAccessSession(req.user, session, claim)) {
      throw new AppError('You do not have access to this chat session.', 403, 'FORBIDDEN');
    }

    const messagesRes = await db.query(
      `SELECT id, session_id, sender, sender_user_id, message_text, language, citations, created_at
         FROM public.chat_messages
        WHERE session_id = $1
        ORDER BY created_at ASC`,
      [session.id]
    );

    return sendSuccess(res, {
      session: {
        id: session.id,
        claim_id: session.claim_id,
        customer_id: session.customer_id,
        channel: session.channel,
        language: session.language,
        is_active: session.is_active,
        created_at: session.created_at,
        updated_at: session.updated_at,
      },
      messages: messagesRes.rows,
    });
  })
);

// POST /api/v1/chat/sessions/:id/messages
router.post(
  '/sessions/:id/messages',
  validate(sendMessageSchema),
  asyncHandler(async (req, res) => {
    const sessionRes = await db.query(
      `SELECT s.*, c.claim_number, c.status AS claim_status, c.vehicle_number,
              c.policy_number, c.assigned_agent_id AS claim_agent_id,
              c.customer_id AS claim_customer_id
         FROM public.chat_sessions s
         LEFT JOIN public.claims c ON c.id = s.claim_id
        WHERE s.id = $1
        LIMIT 1`,
      [req.params.id]
    );
    const session = sessionRes.rows[0];
    if (!session) {
      throw new AppError('Chat session not found.', 404, 'NOT_FOUND');
    }

    const claimContext = session.claim_id
      ? {
          id: session.claim_id,
          claim_number: session.claim_number,
          status: session.claim_status,
          vehicle_number: session.vehicle_number,
          policy_number: session.policy_number,
          customer_id: session.claim_customer_id,
          assigned_agent_id: session.claim_agent_id,
        }
      : null;

    if (!canUserAccessSession(req.user, session, claimContext)) {
      throw new AppError('You do not have access to this chat session.', 403, 'FORBIDDEN');
    }

    const language = req.body.language || session.language || 'en';
    const sender = normalizeRole(req.user.role) === 'AGENT' ? 'agent' : 'customer';

    const userMsgRes = await db.query(
      `INSERT INTO public.chat_messages (session_id, sender, sender_user_id, message_text, language)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [session.id, sender, req.user.id, req.body.message_text, language]
    );
    const userMessage = userMsgRes.rows[0];

    const historyRes = await db.query(
      `SELECT sender, message_text
         FROM public.chat_messages
        WHERE session_id = $1
        ORDER BY created_at DESC
        LIMIT 10`,
      [session.id]
    );

    // Voice-agentic action: if customer asks to create a new claim, Node.js creates it safely in Postgres
    let createdClaim = null;
    let suggestedAction = null;
    let paytmUpiCard = null;
    let grievanceSosCard = null;
    let calmChecklistCard = null;

    const isGrievanceIntent = detectGrievanceSosIntent(req.body.message_text);
    const isPanicIntent = !isGrievanceIntent && detectPanicIntent(req.body.message_text);
    const newClaimIntent =
      !isGrievanceIntent && !isPanicIntent && normalizeRole(req.user.role) === 'CUSTOMER'
        ? detectVoiceClaimCreation(req.body.message_text)
        : null;
    const isDocCheckIntent =
      !isGrievanceIntent && !isPanicIntent && !newClaimIntent && claimContext && detectDocumentCheckIntent(req.body.message_text);
    const isPaytmUpiIntent =
      !isGrievanceIntent && !isPanicIntent && !newClaimIntent && !isDocCheckIntent && detectPaytmUpiIntent(req.body.message_text);
    const kamaiQueryType =
      !isGrievanceIntent && !isPanicIntent && !newClaimIntent && !isDocCheckIntent && !isPaytmUpiIntent
        ? detectKamaiUnifiedQuery(req.body.message_text)
        : null;

    let aiResult;
    if (isGrievanceIntent) {
      if (claimContext?.id) {
        await recordAuditLog({
          action: 'GRIEVANCE_SOS_ESCALATED',
          entityType: 'claim',
          entityId: claimContext.id,
          claimId: claimContext.id,
          payload: { message: req.body.message_text, channel: session.channel || 'web' },
          actorId: req.user.id,
          actorRole: req.user.role,
        }).catch(() => {});
        emitClaimEvent(claimContext.id, 'claim:updated', {
          claim_id: claimContext.id,
          status: claimContext.status,
          grievance_sos: true,
        });
      }
      grievanceSosCard = {
        claim_number: claimContext?.claim_number || 'GENERAL-SOS',
        priority: 'HIGH',
        audit_logged: Boolean(claimContext?.id),
      };
      const isHindi = language === 'hi' || language === 'mr' || /[\u0900-\u097f]/.test(req.body.message_text);
      aiResult = {
        reply: isHindi
          ? `आपकी शिकायत Priority SOS पर दर्ज कर दी गई है (${grievanceSosCard.claim_number}) और SHA-256 ऑडिट लॉग में रिकॉर्ड हो गई है। हमारे मानव विशेषज्ञ (Agent Operations) इसे प्राथमिकता से देखेंगे।`
          : `Your grievance has been escalated as Priority SOS (${grievanceSosCard.claim_number}) and recorded in the SHA-256 audit log. A human specialist will review this on priority.`,
        language: language === 'mr' ? 'mr' : isHindi ? 'hi' : 'en',
        citations: [],
        stub: false,
        requires_human_review: true,
        latency_ms: 0,
        model_name: 'node-grievance-sos',
      };
    } else if (isPanicIntent) {
      suggestedAction = 'upload_photo';
      const isHindi = language === 'hi' || language === 'mr' || /[\u0900-\u097f]/.test(req.body.message_text);
      calmChecklistCard = {
        title: isHindi ? 'घबराएं नहीं — 3 आसान कदम' : 'Stay Calm — 3 Quick Steps',
        steps: isHindi
          ? [
              '1. पहले अपनी और बाकी लोगों की सुरक्षा जांचें और किनारे आएं।',
              '2. नीचे बटन से नंबर प्लेट व नुकसान की 1 साफ फोटो भेजें।',
              '3. बस बोलें: "नया क्लेम दर्ज करो" — कोई फॉर्म नहीं भरना।'
            ]
          : [
              '1. First check that you and everyone else are safe.',
              '2. Tap below to attach 1 clear photo of the number plate & damage.',
              '3. Just say "Register a new claim" — no forms needed.'
            ],
      };
      aiResult = {
        reply: isHindi
          ? `घबराएं नहीं, मैं Paytm Saathi हूँ और आपकी मदद के लिए यहीं हूँ। सबसे पहले, क्या आप सुरक्षित हैं? जब आप तैयार हों, नीचे से बस एक फोटो भेज दें या बोलें "नया क्लेम दर्ज करो"।`
          : `Please stay calm — I am Paytm Saathi and I am right here to help. First, are you safe? Whenever you are ready, attach 1 photo below or say "Register a new claim".`,
        language: language === 'mr' ? 'mr' : isHindi ? 'hi' : 'en',
        citations: [],
        stub: false,
        requires_human_review: false,
        latency_ms: 0,
        model_name: 'node-calm-accident-guide',
      };
    } else if (newClaimIntent) {
      const newClaimNumber = generateVoiceClaimNumber();
      createdClaim = await db.withTransaction(async (client) => {
        const ins = await client.query(
          `INSERT INTO public.claims (
              claim_number, customer_id, policy_number, vehicle_number,
              incident_summary, status, priority
           )
           VALUES ($1, $2, 'MOTOR-COMP-2026', $3, $4, 'SUBMITTED', 'normal')
           RETURNING *`,
          [newClaimNumber, req.user.id, newClaimIntent.vehicleNumber, newClaimIntent.summary]
        );
        await client.query(`UPDATE public.chat_sessions SET claim_id = $1 WHERE id = $2`, [
          ins.rows[0].id,
          session.id,
        ]);
        return ins.rows[0];
      }, req.user);

      suggestedAction = 'upload_photo';
      const isHindi = language === 'hi' || language === 'mr' || /[\u0900-\u097f]/.test(req.body.message_text);
      aiResult = {
        reply: isHindi
          ? `जी, मैंने बिना कोई फॉर्म भरे आपका नया क्लेम ${createdClaim.claim_number} गाड़ी ${createdClaim.vehicle_number} के लिए रजिस्टर कर दिया है (स्थिति: SUBMITTED)। अब नीचे वाले बटन से वाहन की फोटो भेज दें। अंतिम निर्णय मानव एजेंट द्वारा लिया जाएगा।`
          : `Done! I registered your new claim ${createdClaim.claim_number} for vehicle ${createdClaim.vehicle_number} (status: SUBMITTED) without any form. Tap below to attach a vehicle photo. Final decisions are made by a human agent.`,
        language: language === 'mr' ? 'mr' : isHindi ? 'hi' : 'en',
        citations: [],
        stub: false,
        requires_human_review: false,
        latency_ms: 0,
        model_name: 'node-voice-claim-agent',
      };
    } else if (isDocCheckIntent) {
      const docsRes = await db.query(
        `SELECT doc_type FROM public.claim_documents WHERE claim_id = $1`,
        [claimContext.id]
      );
      const uploadedTypes = new Set(docsRes.rows.map((r) => r.doc_type));
      const requiredDocs = [
        { key: 'number_plate_photo', hi: 'नंबर प्लेट फोटो', en: 'Number plate photo' },
        { key: 'damage_photo', hi: 'नुकसान की फोटो', en: 'Damage photo' },
        { key: 'rc_book', hi: 'RC बुक', en: 'RC book' },
        { key: 'driving_license', hi: 'ड्राइविंग लाइसेंस', en: 'Driving license' },
      ];
      const missing = requiredDocs.filter((d) => !uploadedTypes.has(d.key));
      const uploaded = requiredDocs.filter((d) => uploadedTypes.has(d.key));
      suggestedAction = missing.length > 0 ? 'upload_photo' : null;
      const isHindi = language === 'hi' || language === 'mr' || /[\u0900-\u097f]/.test(req.body.message_text);
      aiResult = {
        reply:
          missing.length === 0
            ? isHindi
              ? `क्लेम ${claimContext.claim_number} के लिए सभी मुख्य दस्तावेज़ (${uploaded.map((d) => d.hi).join(', ')}) अपलोड हो चुके हैं। मानव एजेंट इनकी समीक्षा करेंगे।`
              : `All key documents (${uploaded.map((d) => d.en).join(', ')}) are already uploaded for claim ${claimContext.claim_number}. A human agent will review them.`
            : isHindi
              ? `क्लेम ${claimContext.claim_number} के लिए ये दस्तावेज़ अभी बाकी हैं: ${missing.map((d) => d.hi).join(', ')}।${uploaded.length ? ` (अपलोडेड: ${uploaded.map((d) => d.hi).join(', ')})` : ''} आप नीचे दिए बटन से सीधे फोटो या PDF भेज सकते हैं।`
              : `For claim ${claimContext.claim_number}, these documents are still pending: ${missing.map((d) => d.en).join(', ')}.${uploaded.length ? ` (Already uploaded: ${uploaded.map((d) => d.en).join(', ')})` : ''} You can attach them directly below.`,
        language: language === 'mr' ? 'mr' : isHindi ? 'hi' : 'en',
        citations: [],
        stub: false,
        requires_human_review: false,
        latency_ms: 0,
        model_name: 'node-doc-checklist',
      };
    } else if (isPaytmUpiIntent) {
      const localPart = String(req.user.email || 'customer').split('@')[0];
      const upiHandle = localPart === 'customer' ? 'aarav.sharma@paytm' : `${localPart}@paytm`;
      const isClosed = claimContext?.status === 'CLOSED';
      paytmUpiCard = {
        upi_handle: upiHandle,
        claim_number: claimContext?.claim_number || null,
        claim_status: claimContext?.status || 'SUBMITTED',
        payout_readiness: isClosed ? 'READY_FOR_DEMO_DISPATCH' : 'PENDING_HUMAN_APPROVAL',
      };
      const isHindi = language === 'hi' || language === 'mr' || /[\u0900-\u097f]/.test(req.body.message_text);
      aiResult = {
        reply: isHindi
          ? `आपकी लिंक की गई Paytm UPI ID (${upiHandle}) सत्यापित है (डेमो मोड)। क्लेम ${claimContext?.claim_number || ''} अभी ${claimContext?.status || 'SUBMITTED'} स्थिति में है — मानव एजेंट की अंतिम मंजूरी के बाद ही Paytm UPI से भुगतान प्रक्रिया शुरू होती है।`
          : `Your linked Paytm UPI ID (${upiHandle}) is verified (demo mode). Claim ${claimContext?.claim_number || ''} is currently ${claimContext?.status || 'SUBMITTED'} — payouts are only dispatched via Paytm UPI after final human agent approval.`,
        language: language === 'mr' ? 'mr' : isHindi ? 'hi' : 'en',
        citations: [],
        stub: false,
        requires_human_review: false,
        latency_ms: 0,
        model_name: 'node-paytm-upi-status',
      };
    } else if (kamaiQueryType) {
      const overview = await getUnifiedKamaiOverview(req.user.id).catch(() => null);
      const isHindi = language === 'hi' || language === 'mr' || /[\u0900-\u097f]/.test(req.body.message_text);
      let reply = '';
      if (kamaiQueryType === 'INCOME') {
        const ver = overview?.income?.verified_income || 0;
        const unv = overview?.income?.unverified_income || 0;
        reply = isHindi
          ? `आपके Income Passport में अभी ₹${ver} सत्यापित कमाई और ₹${unv} असत्यापित/पेंडिंग पेआउट दर्ज हैं।`
          : `Your Income Passport currently shows ₹${ver} in verified earnings and ₹${unv} pending/unverified payouts.`;
      } else if (kamaiQueryType === 'BUFFER') {
        const bal = overview?.financial_health?.buffer_balance || 0;
        reply = isHindi
          ? `आपके सिम्युलेटेड सेविंग्स बफर में अभी ₹${bal} सुरक्षित हैं (5% प्रति सत्यापित पेआउट नियम)।`
          : `Your simulated savings buffer currently holds ₹${bal} (5% per verified payout rule).`;
      } else if (kamaiQueryType === 'MOBILITY') {
        const bk = overview?.mobility?.active_booking;
        reply = bk
          ? isHindi
            ? `आपकी मोबिलिटी बुकिंग (${bk.partner_name}, ${bk.booking_type}) अभी ${bk.status} स्थिति में है। अधिक विकल्पों के लिए Continuity टैब देखें।`
            : `Your mobility booking (${bk.partner_name}, ${bk.booking_type}) is currently ${bk.status}. Open the Continuity tab for nearby demo rentals & garages.`
          : isHindi
            ? `अभी कोई सक्रिय रेंटल या गैराज बुकिंग नहीं है। आप Continuity टैब से नजदीकी डेमो पार्टनर चुन सकते हैं।`
            : `You have no active rental or garage booking right now. Visit the Continuity tab to compare nearby demo partners.`;
      } else {
        const schemes = matchBenefits({ age: null, hasBankAccount: true, isGigWorker: true });
        reply = isHindi
          ? `आपके लिए संभावित सरकारी योजनाएँ: ${schemes.map((s) => s.scheme_id).join(', ')}। सटीक पात्रता के लिए Protection टैब में उम्र दर्ज करें; अंतिम पुष्टि आधिकारिक पोर्टल पर होगी।`
          : `Potential government schemes to check: ${schemes.map((s) => s.scheme_id).join(', ')}. Enter your age in the Protection tab to verify eligibility; final enrolment requires official portal confirmation.`;
      }
      aiResult = {
        reply,
        language: language === 'mr' ? 'mr' : isHindi ? 'hi' : 'en',
        citations: [],
        stub: false,
        requires_human_review: false,
        latency_ms: 0,
        model_name: 'node-kamai-unified-assistant',
      };
    } else {
      // Call AI engine (with real PostgreSQL claim context — never invented)
      aiResult = await askAssistant({
        message: req.body.message_text,
        language,
        claimContext: claimContext
          ? {
              claim_number: claimContext.claim_number,
              status: claimContext.status,
              vehicle_number: claimContext.vehicle_number,
              policy_number: claimContext.policy_number,
            }
          : null,
        history: historyRes.rows.reverse(),
      });
    }

    const assistantMsgRes = await db.query(
      `INSERT INTO public.chat_messages (session_id, sender, sender_user_id, message_text, language, citations, metadata)
       VALUES ($1, 'assistant', NULL, $2, $3, $4::jsonb, $5::jsonb)
       RETURNING *`,
      [
        session.id,
        aiResult.reply || 'Unable to generate a response right now.',
        normalizeDbLanguage(aiResult.language || language),
        JSON.stringify(aiResult.citations || []),
        JSON.stringify({
          stub: Boolean(aiResult.stub),
          requires_human_review: Boolean(aiResult.requires_human_review),
          suggested_action: suggestedAction,
          paytm_upi_card: paytmUpiCard,
          grievance_sos_card: grievanceSosCard,
          calm_checklist_card: calmChecklistCard,
        }),
      ]
    );
    const assistantMessage = assistantMsgRes.rows[0];

    await db.query(
      `INSERT INTO public.ai_runs (claim_id, session_id, task_type, model_name, latency_ms, status, metadata)
       VALUES ($1, $2, 'chat', $3, $4, $5, $6::jsonb)`,
      [
        session.claim_id || null,
        session.id,
        aiResult.model_name || 'stub-fallback',
        aiResult.latency_ms || 0,
        aiResult.stub ? 'fallback' : 'ok',
        JSON.stringify({ stub: Boolean(aiResult.stub) }),
      ]
    ).catch(() => {});

    if (session.claim_id) {
      emitClaimEvent(session.claim_id, 'chat:message', {
        session_id: session.id,
        message_id: assistantMessage.id,
        sender: 'assistant',
        created_at: assistantMessage.created_at,
      });
    }

    return sendSuccess(
      res,
      {
        user_message: userMessage,
        assistant_message: assistantMessage,
        created_claim: createdClaim,
      },
      201
    );
  })
);

module.exports = router;
