const express = require('express');
const { z } = require('zod');
const { authenticate } = require('../middleware/auth');
const { audioUpload } = require('../middleware/upload');
const { validate } = require('../middleware/validate');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const { transcribeAudio, synthesizeSpeech } = require('../services/voiceService');

const router = express.Router();

function normalizeLang(value) {
  const v = String(value || 'hi').toLowerCase();
  if (v.startsWith('en')) return 'en';
  if (v.startsWith('mr')) return 'mr';
  return 'hi'; // maps 'hi', 'hi-IN', 'hinglish' -> 'hi'
}

const speakSchema = z.object({
  text: z.string().min(1).max(2500).trim(),
  language: z.string().optional().default('hi').transform(normalizeLang),
});

router.use(authenticate);

// POST /api/v1/voice/transcribe
router.post(
  '/transcribe',
  audioUpload.single('audio'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new AppError('No audio file provided in field "audio".', 400, 'FILE_REQUIRED');
    }
    const language = normalizeLang(req.body.language);
    const result = await transcribeAudio({
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
      filename: req.file.originalname,
      language,
    });
    return sendSuccess(res, result);
  })
);

// POST /api/v1/voice/speak
router.post(
  '/speak',
  validate(speakSchema),
  asyncHandler(async (req, res) => {
    const result = await synthesizeSpeech({
      text: req.body.text,
      language: req.body.language,
    });
    return sendSuccess(res, result);
  })
);

module.exports = router;
