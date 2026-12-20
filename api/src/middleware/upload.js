const multer = require('multer');
const { AppError } = require('./errorHandler');

const ALLOWED_DOCUMENT_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
]);

const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
    files: 1,
  },
  fileFilter(req, file, cb) {
    if (!ALLOWED_DOCUMENT_MIMES.has(file.mimetype)) {
      return cb(new AppError('Unsupported file type. Allowed: JPEG, PNG, WebP, PDF.', 400, 'INVALID_FILE_TYPE'));
    }
    return cb(null, true);
  },
});

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024, // 8 MB
    files: 1,
  },
  fileFilter(req, file, cb) {
    const baseMime = String(file.mimetype || '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
      return cb(
        new AppError(`Unsupported audio type (${file.mimetype}). Allowed: WAV, MP3, WebM, OGG, M4A.`, 400, 'INVALID_AUDIO_TYPE')
      );
    }
    return cb(null, true);
  },
});

module.exports = {
  documentUpload,
  audioUpload,
  ALLOWED_DOCUMENT_MIMES,
  ALLOWED_AUDIO_MIMES,
};
