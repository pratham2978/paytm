import { useEffect, useRef, useState } from "react";
import { Volume2, Square } from "lucide-react";
import api from "../api";

/**
 * Plays speech for a final authority-gated assistant message via POST /api/v1/voice/speak.
 * Falls back gracefully to text if Sarvam TTS is unavailable.
 */
export default function SpeechPlayer({ text, language = "hi" }) {
  const [status, setStatus] = useState("IDLE");
  const [note, setNote] = useState("");
  const audioRef = useRef(null);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  async function handlePlay() {
    if (!text?.trim()) return;
    setStatus("LOADING");
    setNote("");
    try {
      const res = await api.post("/voice/speak", { text, language });
      const data = res.data || {};
      if (!data.audio_base64) {
        setStatus("ERROR");
        setNote(data.message || "Voice playback unavailable. Please read the text.");
        return;
      }
      const audio = new Audio(`data:${data.mime_type || "audio/wav"};base64,${data.audio_base64}`);
      audioRef.current = audio;
      audio.onended = () => setStatus("IDLE");
      audio.onerror = () => {
        setStatus("ERROR");
        setNote("Unable to play audio.");
      };
      await audio.play();
      setStatus("PLAYING");
    } catch {
      setStatus("ERROR");
      setNote("Voice unavailable. Please read the text response.");
    }
  }

  function handleStop() {
    audioRef.current?.pause();
    if (audioRef.current) audioRef.current.currentTime = 0;
    setStatus("IDLE");
  }

  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 6 }}>
      {status !== "PLAYING" ? (
        <button
          type="button"
          onClick={handlePlay}
          disabled={status === "LOADING"}
          style={{
            background: "transparent",
            border: 0,
            color: "var(--cyan)",
            fontSize: 12,
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            padding: 0
          }}
        >
          <Volume2 size={13} />
          {status === "LOADING" ? "Generating..." : "Listen"}
        </button>
      ) : (
        <button
          type="button"
          onClick={handleStop}
          style={{
            background: "transparent",
            border: 0,
            color: "var(--coral)",
            fontSize: 12,
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            padding: 0
          }}
        >
          <Square size={12} /> Stop
        </button>
      )}
      {note && <span className="muted" style={{ fontSize: 11 }}>{note}</span>}
    </span>
  );
}
