const env = require('../config/env');

const LANGUAGE_MAP = {
  en: 'en-IN',
  hi: 'hi-IN',
  mr: 'mr-IN',
};

function mapLanguageCode(lang) {
  return LANGUAGE_MAP[lang] || 'hi-IN';
}

async function transcribeAudio({ buffer, mimeType, filename, language = 'hi' }) {
  if (!env.SARVAM_API_KEY) {
    return {
      transcript: '',
      language,
      provider: 'sarvam',
      fallback: true,
      message: 'Voice provider is not configured (SARVAM_API_KEY missing). Please type your message.',
    };
  }

  try {
    const formData = new FormData();
    const cleanMime = String(mimeType || 'audio/wav').split(';')[0].trim().toLowerCase();
    const blob = new Blob([buffer], { type: cleanMime });
    formData.append('file', blob, filename || 'audio.wav');
    formData.append('model', 'saaras:v4');
    formData.append('mode', 'transcribe');
    formData.append('language_code', mapLanguageCode(language));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), env.AI_SERVICE_TIMEOUT_MS);
    try {
      const response = await fetch(`${env.SARVAM_API_URL.replace(/\/$/, '')}/speech-to-text`, {
        method: 'POST',
        headers: {
          'api-subscription-key': env.SARVAM_API_KEY,
        },
        body: formData,
        signal: controller.signal,
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        console.error('[sarvam:stt] HTTP', response.status, errBody.slice(0, 300));
        return {
          transcript: '',
          language,
          provider: 'sarvam',
          fallback: true,
          message: `Voice transcription failed (HTTP ${response.status}). Please type your message instead.`,
        };
      }

      const data = await response.json();
      return {
        transcript: data.transcript || '',
        language: data.language_code || language,
        provider: 'sarvam',
        fallback: false,
      };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return {
      transcript: '',
      language,
      provider: 'sarvam',
      fallback: true,
      message: 'Voice transcription service is currently unavailable. Please type your message.',
    };
  }
}

async function synthesizeSpeech({ text, language = 'hi' }) {
  if (!env.SARVAM_API_KEY) {
    return {
      audio_base64: null,
      mime_type: 'audio/wav',
      language,
      provider: 'sarvam',
      fallback: true,
      message: 'Voice synthesis provider is not configured (SARVAM_API_KEY missing).',
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), env.AI_SERVICE_TIMEOUT_MS);
    try {
      const response = await fetch(`${env.SARVAM_API_URL.replace(/\/$/, '')}/text-to-speech`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': env.SARVAM_API_KEY,
        },
        body: JSON.stringify({
          inputs: [text],
          target_language_code: mapLanguageCode(language),
          model: 'bulbul:v4-flash',
          speaker: 'shubh_enhi_ads',
          output_audio_codec: 'wav',
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        return {
          audio_base64: null,
          mime_type: 'audio/wav',
          language,
          provider: 'sarvam',
          fallback: true,
          message: `Voice synthesis failed (HTTP ${response.status}).`,
        };
      }

      const data = await response.json();
      const firstAudio = Array.isArray(data.audios) ? data.audios[0] : null;
      return {
        audio_base64: firstAudio || null,
        mime_type: 'audio/wav',
        language,
        provider: 'sarvam',
        fallback: !firstAudio,
      };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return {
      audio_base64: null,
      mime_type: 'audio/wav',
      language,
      provider: 'sarvam',
      fallback: true,
      message: 'Voice synthesis service is currently unavailable.',
    };
  }
}

module.exports = {
  transcribeAudio,
  synthesizeSpeech,
};
