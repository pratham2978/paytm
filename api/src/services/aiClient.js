const { z } = require('zod');
const env = require('../config/env');
const { AppError } = require('../middleware/errorHandler');

const aiResponseSchema = z.object({
  success: z.boolean(),
  data: z.record(z.any()).nullish(),
  error: z
    .object({
      code: z.string().optional(),
      message: z.string(),
    })
    .nullish(),
});

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callAiEngine(endpoint, payload, { method = 'POST', retries = 0, idempotent = false } = {}) {
  const url = `${env.AI_SERVICE_URL.replace(/\/$/, '')}${endpoint}`;
  const attempts = idempotent ? Math.max(1, retries + 1) : 1;
  let lastError = null;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetchWithTimeout(
        url,
        {
          method,
          headers: {
            'Content-Type': 'application/json',
            'x-internal-api-key': env.INTERNAL_API_KEY,
          },
          body: method === 'GET' ? undefined : JSON.stringify(payload || {}),
        },
        env.AI_SERVICE_TIMEOUT_MS
      );

      const json = await response.json().catch(() => null);
      if (!response.ok) {
        const message = (json && json.error && json.error.message) || `AI engine responded with HTTP ${response.status}`;
        throw new AppError(message, response.status >= 500 ? 503 : response.status, 'AI_SERVICE_ERROR');
      }

      const validated = aiResponseSchema.safeParse(json);
      if (!validated.success) {
        throw new AppError('AI engine returned an invalid JSON contract.', 502, 'AI_INVALID_RESPONSE');
      }

      return validated.data;
    } catch (err) {
      lastError = err;
      const isTimeout = err && err.name === 'AbortError';
      const shouldRetry = idempotent && attempt < attempts && (isTimeout || (err.statusCode && err.statusCode >= 500));
      if (!shouldRetry) break;
    }
  }

  if (env.AI_STUB_MODE) {
    console.warn('[aiClient] falling back to stub:', lastError ? lastError.message : 'unknown error');
    return buildStubResponse(endpoint, payload);
  }

  if (lastError instanceof AppError) {
    throw lastError;
  }
  const message =
    lastError && lastError.name === 'AbortError'
      ? 'AI engine request timed out.'
      : 'AI engine is currently unavailable.';
  throw new AppError(message, 503, 'AI_SERVICE_UNAVAILABLE');
}

function buildStubResponse(endpoint, payload = {}) {
  const text = String(payload.message || payload.query || '').toLowerCase();

  if (endpoint.includes('/chat') || endpoint.includes('/rag')) {
    const status = payload.claimContext && payload.claimContext.status;
    const claimNumber = payload.claimContext && payload.claimContext.claim_number;
    let reply;

    if (text.includes('kaha') || text.includes('status') || text.includes('pahucha') || text.includes('स्थिति')) {
      reply = status
        ? `Your claim ${claimNumber || ''} is currently in status ${status}. Please upload any pending documents if requested; a human agent handles all approvals and final decisions.`
        : 'I could not find an active claim linked to this conversation. Please select or create a claim first.';
    } else if (text.includes('document') || text.includes('doc') || text.includes('rc') || text.includes('photo')) {
      reply =
        'Typically required documents include: RC book, driving licence, policy copy, clear damage photos, number plate photo, and repair estimate. AI only verifies quality; final approval requires a human agent.';
    } else {
      reply =
        'Namaste! I am Paytm Saathi Assistant (stub mode while Python AI engine is offline). I can check your live claim status from the database and guide you on required documents. Human agents make all claim decisions.';
    }

    return {
      success: true,
      data: {
        reply,
        language: payload.language || 'en',
        citations: [],
        missing_documents: [],
        requires_human_review: false,
        stub: true,
      },
    };
  }

  if (endpoint.includes('/analyze-document')) {
    return {
      success: true,
      data: {
        document_type: payload.doc_type || 'other',
        extracted_fields: {},
        confidence: 0.0,
        warnings: ['AI engine offline — stub analysis returned; human verification required.'],
        requires_human_review: true,
        stub: true,
      },
    };
  }

  return {
    success: true,
    data: {
      summary: 'AI engine is running in stub mode.',
      warnings: ['AI engine offline — no model inference performed.'],
      requires_human_review: true,
      stub: true,
    },
  };
}

async function askAssistant({ message, language = 'en', claimContext = null, history = [] }) {
  const startedAt = Date.now();
  const response = await callAiEngine(
    '/internal/ai/chat',
    { message, language, claimContext, history },
    { method: 'POST', retries: 1, idempotent: true }
  );
  return {
    ...response.data,
    latency_ms: Date.now() - startedAt,
    model_name: response.data && response.data.stub ? 'stub-fallback' : 'gemini-via-fastapi',
  };
}

async function analyzeDocument({ documentId, docType, storagePath, vehicleNumber }) {
  const startedAt = Date.now();
  const response = await callAiEngine(
    '/internal/ai/analyze-document',
    {
      document_id: documentId,
      doc_type: docType,
      storage_path: storagePath,
      expected_vehicle_number: vehicleNumber,
    },
    { method: 'POST', retries: 1, idempotent: true }
  );
  return {
    ...response.data,
    latency_ms: Date.now() - startedAt,
    model_name: response.data && response.data.stub ? 'stub-fallback' : 'vision-ocr-via-fastapi',
  };
}

async function verifyVehiclePhoto({ buffer, mimeType = 'image/jpeg', expectedVehicleNumber }) {
  const startedAt = Date.now();
  const url = `${env.AI_SERVICE_URL.replace(/\/$/, '')}/ai/vision/verify`;
  try {
    const response = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-api-key': env.INTERNAL_API_KEY,
        },
        body: JSON.stringify({
          image_base64: buffer.toString('base64'),
          expected_vehicle_number: expectedVehicleNumber,
          mime_type: mimeType,
        }),
      },
      Math.min(env.AI_SERVICE_TIMEOUT_MS, 5000)
    );
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const json = await response.json();
    return {
      ...json,
      latency_ms: Date.now() - startedAt,
      model_name: 'opencv+ocr+gemini-vision',
      stub: false,
    };
  } catch (err) {
    // Safe deterministic fallback: NEVER falsely return ACCEPT_FOR_VERIFICATION when AI is offline.
    return {
      decision: 'HUMAN_REVIEW',
      reason: 'Automatic vision verification service is unavailable; routed to human agent review.',
      scores: { blur: 0, brightness: 0, resolution: 0, quality: 0 },
      ocr: { plate: '', confidence: 0 },
      gemini: { visible: false, plate: '', suspected_edit: false },
      plate_format_valid: false,
      plate_match: false,
      readers_agree: false,
      latency_ms: Date.now() - startedAt,
      model_name: 'fallback-human-review',
      stub: true,
    };
  }
}

module.exports = {
  callAiEngine,
  askAssistant,
  analyzeDocument,
  verifyVehiclePhoto,
  aiResponseSchema,
};
