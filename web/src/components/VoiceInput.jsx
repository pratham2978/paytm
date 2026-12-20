import { useRef, useState } from "react";
import { Mic, Square, Send, Trash2 } from "lucide-react";
import api from "../api";
import { startWavRecorder } from "../utils/wavRecorder";

/**
 * Records audio in the browser, sends it to POST /api/v1/voice/transcribe,
 * lets the user review/edit the transcript, then submits via onTranscriptSubmit.
 */
export default function VoiceInput({ language = "hi", onTranscriptSubmit }) {
  const [status, setStatus] = useState("IDLE");
  const [transcript, setTranscript] = useState("");
  const [detectedLanguage, setDetectedLanguage] = useState("");
  const [error, setError] = useState("");

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);

  async function startRecording() {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("ERROR");
      setError("Microphone is not supported by this browser.");
      return;
    }

    try {
      setStatus("REQUESTING_PERMISSION");
      recorderRef.current = await startWavRecorder();
      setStatus("RECORDING");
    } catch (err) {
      setStatus("ERROR");
      setError(err.message || "Microphone access denied.");
    }
  }

  async function stopRecording() {
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (!recorder) {
      setStatus("IDLE");
      return;
    }
    setStatus("TRANSCRIBING");
    const wavBlob = recorder.stop();
    if (!wavBlob || wavBlob.size < 1000) {
      setStatus("ERROR");
      setError("Recording was too short. Please try again.");
      return;
    }
    await transcribeAudio(wavBlob);
  }

  async function transcribeAudio(blob) {
    try {
      const fd = new FormData();
      fd.append("audio", blob, "recording.wav");
      fd.append("language", language);

      const res = await api.post("/voice/transcribe", fd, {
        headers: { "Content-Type": "multipart/form-data" }
      });

      const data = res.data || {};
      if (data.fallback || !data.transcript?.trim()) {
        setStatus("ERROR");
        setError(data.message || "Could not transcribe audio. Please type your message.");
        return;
      }

      setTranscript(data.transcript);
      setDetectedLanguage(data.language || language);
      setStatus("TRANSCRIPT_REVIEW");
    } catch (err) {
      setStatus("ERROR");
      setError(String(err));
    }
  }

  async function handleSubmit() {
    const clean = transcript.trim();
    if (!clean) {
      setError("Transcript cannot be empty.");
      return;
    }
    try {
      setStatus("SENDING");
      await onTranscriptSubmit({ text: clean, language: detectedLanguage || language });
      setTranscript("");
      setDetectedLanguage("");
      setStatus("IDLE");
    } catch (err) {
      setStatus("ERROR");
      setError(String(err));
    }
  }

  return (
    <div style={{ marginTop: 10 }}>
      {status === "IDLE" && (
        <button className="secondary-btn" type="button" onClick={startRecording}>
          <Mic size={15} /> Record voice
        </button>
      )}

      {status === "REQUESTING_PERMISSION" && (
        <p className="muted" style={{ fontSize: 12 }}>Requesting microphone permission...</p>
      )}

      {status === "RECORDING" && (
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span className="error-text mono" style={{ fontSize: 12 }}>Recording...</span>
          <button className="primary-btn" type="button" onClick={stopRecording}>
            <Square size={14} /> Stop
          </button>
        </div>
      )}

      {status === "TRANSCRIBING" && (
        <p className="muted" style={{ fontSize: 12 }}>Transcribing speech...</p>
      )}

      {status === "TRANSCRIPT_REVIEW" && (
        <div className="form-field" style={{ marginTop: 8 }}>
          <label htmlFor="voice-transcript">Review &amp; edit transcript ({detectedLanguage})</label>
          <textarea
            id="voice-transcript"
            rows={3}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
          />
          <div style={{ display: "flex", gap: 8 }}>
            <button className="primary-btn" type="button" onClick={handleSubmit}>
              <Send size={14} /> Send
            </button>
            <button
              className="secondary-btn"
              type="button"
              onClick={() => {
                setTranscript("");
                setStatus("IDLE");
              }}
            >
              <Trash2 size={14} /> Discard
            </button>
          </div>
        </div>
      )}

      {status === "SENDING" && (
        <p className="muted" style={{ fontSize: 12 }}>Sending transcript...</p>
      )}

      {status === "ERROR" && (
        <div style={{ marginTop: 6 }}>
          <p className="error-text" style={{ margin: "0 0 6px" }}>{error}</p>
          <button className="secondary-btn" type="button" onClick={() => setStatus("IDLE")}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
