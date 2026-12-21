import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Send,
  Paperclip,
  ArrowUpRight,
  List,
  ShieldCheck,
  Mic,
  Square,
  Volume2
} from "lucide-react";
import api from "../api";
import { createSaathiSocket } from "../socket";
import { startWavRecorder } from "../utils/wavRecorder";
import { downloadSettlementCertificate } from "../utils/settlementCertificate";
import VoiceInput from "../components/VoiceInput";
import SpeechPlayer from "../components/SpeechPlayer";
import LanguageSelector from "../components/claims/LanguageSelector";
import { LoadingState, ErrorState } from "../components/claims/ClaimExperienceStates";

const QUICK_PROMPTS = {
  hi: [
    "मेरा क्लेम कहाँ तक पहुँचा?",
    "कौन से दस्तावेज़ चाहिए?",
    "पॉलिसी में क्या कवर है?",
    "नया क्लेम दर्ज करो MH12AB1234 बंपर डेंट हुआ है",
    "मेरा पैसा कहाँ आएगा? (Paytm UPI)",
    "गाड़ी ठुक गई, समझ नहीं आ रहा क्या करूं",
    "मेरा क्लेम अटका है, एजेंट से बात कराओ"
  ],
  en: [
    "What is my claim status?",
    "Which documents are required?",
    "What does my policy cover?",
    "Register a new claim for MH12AB1234 bumper dent",
    "Where will my Paytm UPI payout arrive?",
    "I had an accident, I'm panicking help me",
    "My claim is stuck, escalate to senior agent"
  ],
  mr: [
    "माझा क्लेम कुठवर आला आहे?",
    "कोणती कागदपत्रे लागतील?",
    "पॉलिसीमध्ये काय कव्हर आहे?",
    "नवीन क्लेम नोंदवा MH12AB1234 बंपर डेंट झाला आहे",
    "माझे पैसे कुठे येतील? (Paytm UPI)",
    "अपघात झाला आहे, मला मदत करा",
    "माझा क्लेम अडकला आहे, एजेंटशी बोलायचे आहे"
  ]
};

export default function ConversationHome() {
  const [claims, setClaims] = useState([]);
  const [selectedClaimId, setSelectedClaimId] = useState(null);
  const [loadingClaims, setLoadingClaims] = useState(true);
  const [error, setError] = useState("");

  const [language, setLanguage] = useState("hi");
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [liveMode, setLiveMode] = useState(false);
  const [soundboxEnabled, setSoundboxEnabled] = useState(true);
  const [voicePhase, setVoicePhase] = useState("idle"); // idle | listening | thinking | speaking

  const fileInputRef = useRef(null);
  const bottomRef = useRef(null);
  const liveRecorderRef = useRef(null);
  const liveStreamRef = useRef(null);
  const liveChunksRef = useRef([]);
  const liveAudioRef = useRef(null);
  const skipWelcomeRef = useRef(false);
  const speechRecRef = useRef(null);
  const liveSpeechTextRef = useRef("");

  const selectedClaim = claims.find((c) => c.id === selectedClaimId) || null;

  const loadClaims = useCallback(async () => {
    setLoadingClaims(true);
    setError("");
    try {
      const res = await api.get("/claims");
      const list = res.data || [];
      setClaims(list);
      if (list.length > 0) {
        setSelectedClaimId((prev) => prev || list[0].id);
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setLoadingClaims(false);
    }
  }, []);

  useEffect(() => {
    loadClaims();
  }, [loadClaims]);

  // Seed/refresh friendly welcome message when active claim or language changes
  useEffect(() => {
    if (!selectedClaim) return;
    if (skipWelcomeRef.current) {
      skipWelcomeRef.current = false;
      return;
    }
    setSessionId(null);
    const welcomeText =
      language === "hi"
        ? `नमस्ते! मैं Paytm Saathi हूँ। आपका क्लेम ${selectedClaim.claim_number} अभी ${selectedClaim.status} स्थिति में है। आप बोलकर या लिखकर कुछ भी पूछ सकते हैं, या नीचे से फोटो भेज सकते हैं।`
        : language === "mr"
          ? `नमस्कार! मी Paytm Saathi आहे. तुमचा क्लेम ${selectedClaim.claim_number} सध्या ${selectedClaim.status} स्थितीत आहे. तुम्ही बोलून किंवा लिहून काहीही विचारू शकता, किंवा खालील बटणावरून फोटो पाठवू शकता.`
          : `Namaste! I am Paytm Saathi. Your claim ${selectedClaim.claim_number} is currently in status ${selectedClaim.status}. Ask anything by voice or text, or attach a vehicle photo below.`;

    setMessages((prev) => {
      if (prev.length > 1) return prev;
      return [
        {
          id: `welcome-${selectedClaim.id}-${language}`,
          sender: "assistant",
          language,
          message_text: welcomeText
        }
      ];
    });
  }, [selectedClaimId, selectedClaim, language]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Live Socket.IO updates for the active claim
  useEffect(() => {
    if (!selectedClaimId) return undefined;
    const socket = createSaathiSocket();
    if (!socket) return undefined;

    socket.on("connect", () => {
      socket.emit("claim:join", selectedClaimId);
    });
    const handleStatusUpdate = (payload) => {
      loadClaims();
      if (soundboxEnabled && payload?.status) {
        const isClosed = payload.status === "CLOSED";
        const alertText =
          language === "hi" || language === "mr"
            ? isClosed
              ? `Paytm Saathi Soundbox अलर्ट: बधाई हो! आपका क्लेम मानव एजेंट द्वारा approve हो गया है। आपका सेटलमेंट सर्टिफिकेट और Paytm UPI (aarav.sharma@paytm) विवरण तैयार है।`
              : `Paytm Saathi Soundbox अलर्ट: आपका क्लेम अब ${payload.status} स्थिति में है।`
            : isClosed
              ? `Paytm Saathi Soundbox alert: Your claim has been approved by a human agent. Your Settlement Certificate and Paytm UPI (aarav.sharma@paytm) dispatch summary are ready.`
              : `Paytm Saathi Soundbox alert: your claim status is now ${payload.status}.`;
        setMessages((prev) => [
          ...prev,
          {
            id: `soundbox-${Date.now()}`,
            sender: "assistant",
            language,
            message_text: alertText
          }
        ]);
        autoSpeakReply(alertText, language).catch(() => {});
      }
    };
    socket.on("claim:status_changed", handleStatusUpdate);
    socket.on("claim:updated", handleStatusUpdate);
    socket.on("verification:done", (payload) => {
      setMessages((prev) => [
        ...prev,
        {
          id: `verify-sock-${Date.now()}`,
          sender: "assistant",
          language,
          verification: payload,
          message_text: `Photo verification: ${payload.decision} — ${payload.reason}`
        }
      ]);
    });

    return () => {
      socket.emit("claim:leave", selectedClaimId);
      socket.disconnect();
    };
  }, [selectedClaimId, language, loadClaims]);

  async function ensureSession() {
    if (sessionId) return sessionId;
    const res = await api.post("/chat/sessions", {
      claim_id: selectedClaimId || undefined,
      channel: "web",
      language: language === "mr" ? "mr" : language === "hi" ? "hi" : "en"
    });
    setSessionId(res.data.id);
    return res.data.id;
  }

  async function submitChatText(text, langOverride) {
    const clean = (text || "").trim();
    if (!clean) return;
    setSending(true);
    setError("");
    const activeLang = langOverride || language;
    try {
      const sid = await ensureSession();
      const res = await api.post(`/chat/sessions/${sid}/messages`, {
        message_text: clean,
        language: activeLang === "mr" ? "mr" : activeLang === "hi" ? "hi" : "en"
      });
      setMessages((prev) => [
        ...prev,
        res.data.user_message,
        {
          ...res.data.assistant_message,
          created_claim: res.data.created_claim || null
        }
      ]);
      if (res.data.created_claim) {
        const newClaim = res.data.created_claim;
        skipWelcomeRef.current = true;
        setClaims((prev) => [
          newClaim,
          ...prev.filter((c) => c.id !== newClaim.id)
        ]);
        setSelectedClaimId(newClaim.id);
      }
      setChatInput("");
      if (soundboxEnabled && res.data.assistant_message?.message_text) {
        autoSpeakReply(
          res.data.assistant_message.message_text,
          res.data.assistant_message.language || activeLang
        ).catch(() => {});
      }
    } catch (err) {
      setError(String(err));
      throw err;
    } finally {
      setSending(false);
    }
  }

  async function autoSpeakReply(text, langCode) {
    if (!text) return;
    setVoicePhase("speaking");
    try {
      const res = await api.post("/voice/speak", {
        text,
        language: langCode === "mr" ? "mr" : langCode === "hi" ? "hi" : "en"
      });
      const data = res.data || {};
      if (!data.audio_base64) {
        if ("speechSynthesis" in window) {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = langCode === "mr" ? "mr-IN" : langCode === "hi" ? "hi-IN" : "en-IN";
          utter.onend = () => setVoicePhase("idle");
          utter.onerror = () => setVoicePhase("idle");
          window.speechSynthesis.speak(utter);
          return;
        }
        setVoicePhase("idle");
        return;
      }
      liveAudioRef.current?.pause();
      const audio = new Audio(`data:${data.mime_type || "audio/wav"};base64,${data.audio_base64}`);
      liveAudioRef.current = audio;
      audio.onended = () => setVoicePhase("idle");
      audio.onerror = () => setVoicePhase("idle");
      try {
        await audio.play();
      } catch {
        if ("speechSynthesis" in window) {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = langCode === "mr" ? "mr-IN" : langCode === "hi" ? "hi-IN" : "en-IN";
          utter.onend = () => setVoicePhase("idle");
          utter.onerror = () => setVoicePhase("idle");
          window.speechSynthesis.speak(utter);
          return;
        }
        setVoicePhase("idle");
      }
    } catch {
      setVoicePhase("idle");
    }
  }

  async function toggleLiveTalk() {
    // Stop speaking if currently playing
    if (voicePhase === "speaking") {
      liveAudioRef.current?.pause();
      setVoicePhase("idle");
      return;
    }

    // Stop recording -> encode real WAV -> auto STT -> auto send -> auto TTS
    if (voicePhase === "listening") {
      const rec = liveRecorderRef.current;
      liveRecorderRef.current = null;
      if (!rec) {
        setVoicePhase("idle");
        return;
      }
      setVoicePhase("thinking");
      try {
        speechRecRef.current?.stop();
      } catch {}
      speechRecRef.current = null;
      const wavBlob = rec.stop();
      const browserTranscript = liveSpeechTextRef.current.trim();
      liveSpeechTextRef.current = "";

      if (!wavBlob || wavBlob.size < 1000) {
        if (!browserTranscript) {
          setError("Recording was too short. Please speak for 1–2 seconds and try again.");
          setVoicePhase("idle");
          return;
        }
      }
      try {
        let transcript = "";
        if (wavBlob && wavBlob.size >= 1000) {
          const fd = new FormData();
          fd.append("audio", wavBlob, "live.wav");
          fd.append("language", language === "mr" ? "mr" : language === "hi" ? "hi" : "en");
          const sttRes = await api.post("/voice/transcribe", fd, {
            headers: { "Content-Type": "multipart/form-data" }
          }).catch(() => null);
          transcript = sttRes?.data?.transcript?.trim() || "";
        }
        if (!transcript) {
          transcript = browserTranscript;
        }
        if (!transcript) {
          setError("Could not hear speech clearly. Please speak closer to the mic or type below.");
          setVoicePhase("idle");
          return;
        }
        setChatInput(transcript);
        const sid = await ensureSession();
        const activeLang = language === "mr" ? "mr" : language === "hi" ? "hi" : "en";
        const chatRes = await api.post(`/chat/sessions/${sid}/messages`, {
          message_text: transcript,
          language: activeLang
        });
        setChatInput("");
        setMessages((prev) => [
          ...prev,
          chatRes.data.user_message,
          {
            ...chatRes.data.assistant_message,
            created_claim: chatRes.data.created_claim || null
          }
        ]);
        if (chatRes.data.created_claim) {
          const newClaim = chatRes.data.created_claim;
          skipWelcomeRef.current = true;
          setClaims((prev) => [
            newClaim,
            ...prev.filter((c) => c.id !== newClaim.id)
          ]);
          setSelectedClaimId(newClaim.id);
        }
        await autoSpeakReply(
          chatRes.data.assistant_message?.message_text,
          chatRes.data.assistant_message?.language || activeLang
        );
      } catch (err) {
        setError(String(err));
        setVoicePhase("idle");
      }
      return;
    }

    setError("");
    liveSpeechTextRef.current = "";
    try {
      liveRecorderRef.current = await startWavRecorder();
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SpeechRec) {
        try {
          const sr = new SpeechRec();
          sr.lang = language === "mr" ? "mr-IN" : language === "hi" ? "hi-IN" : "en-IN";
          sr.continuous = true;
          sr.interimResults = true;
          sr.onresult = (event) => {
            let combined = "";
            for (let i = 0; i < event.results.length; i++) {
              combined += event.results[i][0].transcript + " ";
            }
            const clean = combined.trim();
            if (clean) {
              liveSpeechTextRef.current = clean;
              setChatInput(clean);
            }
          };
          sr.onerror = () => {};
          sr.start();
          speechRecRef.current = sr;
        } catch {}
      }
      setVoicePhase("listening");
    } catch (err) {
      setError(err.message || "Microphone access denied.");
      setVoicePhase("idle");
    }
  }

  async function handleFormSubmit(e) {
    e.preventDefault();
    if (!chatInput.trim()) return;
    await submitChatText(chatInput, language).catch(() => {});
  }

  async function handleQuickFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file || !selectedClaimId) return;
    e.target.value = "";
    setUploading(true);
    setError("");

    setMessages((prev) => [
      ...prev,
      {
        id: `upload-user-${Date.now()}`,
        sender: "customer",
        language,
        message_text: `Uploaded: ${file.name}`
      }
    ]);

    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("doc_type", file.type.startsWith("image/") ? "number_plate_photo" : "other");
      const res = await api.post(`/claims/${selectedClaimId}/documents`, fd, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      const v = res.data?.verification;
      setMessages((prev) => [
        ...prev,
        {
          id: `upload-bot-${Date.now()}`,
          sender: "assistant",
          language,
          verification: v || null,
          message_text: v
            ? `Photo received (${v.decision}): ${v.reason} (Note: human agents handle all approvals.)`
            : "Document saved securely to your claim file."
        }
      ]);
    } catch (err) {
      setError(String(err));
      setMessages((prev) => [
        ...prev,
        {
          id: `upload-err-${Date.now()}`,
          sender: "assistant",
          language,
          message_text: `Upload failed: ${String(err)}`
        }
      ]);
    } finally {
      setUploading(false);
    }
  }

  if (loadingClaims) {
    return <LoadingState message="Loading Saathi Assistant..." />;
  }

  if (error && claims.length === 0) {
    return <ErrorState message={error} onRetry={loadClaims} />;
  }

  const prompts = QUICK_PROMPTS[language] || QUICK_PROMPTS.hi;

  return (
    <div style={{ maxWidth: 920, margin: "0 auto" }}>
      {/* Top compact header */}
      <div className="page-heading" style={{ marginBottom: 18 }}>
        <div>
          <p
            className="mono"
            style={{ color: "var(--lime)", fontSize: 11, margin: "0 0 4px", letterSpacing: "0.1em" }}
          >
            PRIMARY PRODUCT · PS2: CONVERSATIONS, NOT SCREENS
          </p>
          <h1 style={{ fontSize: "clamp(26px, 4vw, 36px)" }}>Paytm Saathi Assistant</h1>
          <p style={{ marginTop: 4 }}>
            Speak or type in Hindi, Marathi, Hinglish, or English. Human agents handle all approvals.
          </p>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <LanguageSelector
            value={language}
            onChange={(val) => {
              setLanguage(val);
              setSessionId(null);
            }}
          />
          <Link className="secondary-btn" to="/app/claims" style={{ padding: "8px 14px", fontSize: 13 }}>
            <List size={15} /> All claims
          </Link>
          <Link className="secondary-btn" to="/app/continuity" style={{ padding: "8px 14px", fontSize: 13 }}>
            Continuity Map
          </Link>
          <Link className="secondary-btn" to="/app/security" style={{ padding: "8px 14px", fontSize: 13 }}>
            <ShieldCheck size={15} /> Security
          </Link>
        </div>
      </div>

      {/* Paytm Signature Hero Card — Unified Active Claim + UPI + Soundbox */}
      {selectedClaim && (
        <div className="paytm-hero-card">
          <div className="paytm-hero-top">
            <div>
              <span className="paytm-eyebrow">PAYTM SAATHI SURAKSHA · LIVE CLAIM</span>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 8 }}>
                <select
                  value={selectedClaimId}
                  onChange={(e) => setSelectedClaimId(e.target.value)}
                  aria-label="Select active claim"
                  className="paytm-claim-select"
                >
                  {claims.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.claim_number} · {c.vehicle_number}
                    </option>
                  ))}
                </select>
                <span className="paytm-status-pill">{selectedClaim.status}</span>
              </div>
            </div>

            <Link to={`/app/claims/${selectedClaim.id}`} className="paytm-hero-link">
              View timeline &amp; docs <ArrowUpRight size={15} />
            </Link>
          </div>

          <div className="paytm-hero-bottom">
            <div className="paytm-chip-group">
              <span className="paytm-glass-chip">Paytm UPI: aarav.sharma@paytm</span>
              <span className="paytm-glass-chip">SHA-256 Trust Shield</span>
            </div>
            <label className="paytm-soundbox-toggle">
              <input
                type="checkbox"
                checked={soundboxEnabled}
                onChange={(e) => setSoundboxEnabled(e.target.checked)}
              />
              Paytm Soundbox Alerts
            </label>
          </div>
        </div>
      )}

      {selectedClaim?.status === "CLOSED" && (
        <div
          className="panel"
          style={{
            marginBottom: 16,
            borderColor: "#00baf2",
            background: "linear-gradient(135deg, #ffffff 0%, #eef8ff 100%)",
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 14
          }}
        >
          <div>
            <span
              className="mono"
              style={{ fontSize: 11, fontWeight: 700, color: "#0077d4", letterSpacing: "0.06em" }}
            >
              PAYTM SETTLEMENT CERTIFICATE (DEMO SIMULATION)
            </span>
            <h3 style={{ margin: "4px 0 4px", fontSize: 18, color: "#002970" }}>
              ₹{Number(selectedClaim.estimated_amount || 15000).toLocaleString("en-IN")} approved for Paytm UPI (aarav.sharma@paytm)
            </h3>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              Claim {selectedClaim.claim_number} ({selectedClaim.vehicle_number}) is human-approved &amp; locked in the SHA-256 audit chain.
            </p>
          </div>
          <button
            type="button"
            className="primary-btn"
            style={{ padding: "10px 18px", fontSize: 13 }}
            onClick={() => downloadSettlementCertificate(selectedClaim)}
          >
            Download Certificate
          </button>
        </div>
      )}

      {error && <p className="error-text" style={{ marginBottom: 10 }}>{error}</p>}

      {/* Main conversation canvas */}
      <div className="panel paytm-chat-shell">
        {/* Hands-free Live Voice Call bar */}
        <div
          className={`paytm-voice-bar ${voicePhase !== "idle" ? `is-${voicePhase}` : ""}`}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button
              type="button"
              className={voicePhase === "listening" ? "danger-btn" : "primary-btn"}
              style={{ padding: "12px 18px", fontSize: 14 }}
              onClick={toggleLiveTalk}
              disabled={voicePhase === "thinking"}
            >
              {voicePhase === "listening" ? (
                <>
                  <Square size={15} /> Stop &amp; send
                </>
              ) : voicePhase === "speaking" ? (
                <>
                  <Volume2 size={16} /> Stop speaking
                </>
              ) : voicePhase === "thinking" ? (
                "Understanding..."
              ) : (
                <>
                  <Mic size={16} /> Talk to Saathi (Auto)
                </>
              )}
            </button>
            <div style={{ fontSize: 13 }}>
              <strong style={{ display: "block" }}>
                {voicePhase === "listening"
                  ? "Listening live..."
                  : voicePhase === "thinking"
                  ? "Transcribing & asking Saathi..."
                  : voicePhase === "speaking"
                  ? "Saathi is speaking..."
                  : "One-tap Live Voice Mode"}
              </strong>
              <span className="muted" style={{ fontSize: 12 }}>
                Speak → Auto-send → Auto-reply with Sarvam voice
              </span>
            </div>
          </div>

          <label
            className="muted"
            style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, cursor: "pointer" }}
          >
            <input
              type="checkbox"
              checked={liveMode}
              onChange={(e) => setLiveMode(e.target.checked)}
            />
            Show edit-transcript mode
          </label>
        </div>

        {/* Quick prompts */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
          {prompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              className="secondary-btn"
              style={{ padding: "7px 13px", fontSize: 12 }}
              disabled={sending}
              onClick={() => submitChatText(prompt, language).catch(() => {})}
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Message stream */}
        <div className="chat-box" style={{ minHeight: 340, maxHeight: 440 }}>
          {messages.map((m) => (
            <div
              key={m.id}
              className={`chat-bubble ${m.sender === "assistant" ? "assistant" : "user"}`}
            >
              <div>{m.message_text}</div>
              {m.created_claim && (
                <div
                  className="mono"
                  style={{
                    marginTop: 8,
                    padding: "8px 10px",
                    borderRadius: 10,
                    background: "var(--ink)",
                    border: "1px solid var(--lime)",
                    fontSize: 11,
                    color: "var(--lime)"
                  }}
                >
                  <div>Claim Registered: {m.created_claim.claim_number}</div>
                  <div className="muted">
                    Vehicle: {m.created_claim.vehicle_number} · Status: {m.created_claim.status}
                  </div>
                </div>
              )}
              {m.metadata?.paytm_upi_card && (
                <div
                  className="mono"
                  style={{
                    marginTop: 8,
                    padding: "8px 10px",
                    borderRadius: 10,
                    background: "var(--ink)",
                    border: "1px solid var(--cyan)",
                    fontSize: 11,
                    color: "var(--navy)"
                  }}
                >
                  <div>Paytm UPI Handle: {m.metadata.paytm_upi_card.upi_handle} (Demo)</div>
                  <div className="muted">
                    Payout: {m.metadata.paytm_upi_card.payout_readiness === "READY_FOR_DEMO_DISPATCH"
                      ? "Ready after Human Sign-off"
                      : "Pending Human Agent Approval"}
                  </div>
                </div>
              )}
              {m.metadata?.calm_checklist_card && (
                <div
                  style={{
                    marginTop: 8,
                    padding: "10px 12px",
                    borderRadius: 12,
                    background: "#eef7ff",
                    border: "1px solid #9fd4ff",
                    fontSize: 12,
                    color: "#002970"
                  }}
                >
                  <strong style={{ display: "block", marginBottom: 4 }}>
                    {m.metadata.calm_checklist_card.title}
                  </strong>
                  {m.metadata.calm_checklist_card.steps.map((s) => (
                    <div key={s} style={{ marginTop: 2 }}>{s}</div>
                  ))}
                </div>
              )}
              {m.metadata?.grievance_sos_card && (
                <div
                  style={{
                    marginTop: 8,
                    padding: "10px 12px",
                    borderRadius: 12,
                    background: "#fff2ef",
                    border: "1px solid #ffb4a3",
                    fontSize: 12,
                    color: "#9f230e"
                  }}
                >
                  <strong style={{ display: "block" }}>
                    PRIORITY GRIEVANCE SOS · {m.metadata.grievance_sos_card.claim_number}
                  </strong>
                  <div>
                    Escalated to Human Specialist ({m.metadata.grievance_sos_card.audit_logged ? "SHA-256 Audit Logged" : "Logged"})
                  </div>
                </div>
              )}
              {m.metadata?.suggested_action === "upload_photo" && (
                <div style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="secondary-btn"
                    style={{ padding: "6px 12px", fontSize: 12 }}
                    disabled={!selectedClaimId || uploading}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Paperclip size={13} />{" "}
                    {language === "hi"
                      ? "फोटो / दस्तावेज़ अपलोड करें"
                      : language === "mr"
                        ? "फोटो / कागदपत्रे अपलोड करा"
                        : "Attach Photo / Document"}
                  </button>
                </div>
              )}
              {m.verification && (
                <div
                  className="mono"
                  style={{
                    marginTop: 8,
                    padding: "8px 10px",
                    borderRadius: 10,
                    background: "var(--ink)",
                    fontSize: 11,
                    color:
                      m.verification.decision === "ACCEPT_FOR_VERIFICATION"
                        ? "var(--lime)"
                        : m.verification.decision === "RETAKE"
                        ? "var(--coral)"
                        : "var(--cyan)"
                  }}
                >
                  <div>Decision: {m.verification.decision}</div>
                  {m.verification.scores && (
                    <div className="muted">
                      Q={m.verification.scores.quality} · Blur={m.verification.scores.blur} · Bright={m.verification.scores.brightness}
                    </div>
                  )}
                </div>
              )}
              {m.sender === "assistant" && (
                <SpeechPlayer text={m.message_text} language={m.language || language} />
              )}
            </div>
          ))}
          {sending && (
            <div className="chat-bubble assistant muted" style={{ fontStyle: "italic" }}>
              Thinking...
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input composer + photo attach */}
        <form className="chat-composer" onSubmit={handleFormSubmit}>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            hidden
            onChange={handleQuickFileUpload}
          />
          <button
            className="secondary-btn"
            type="button"
            title="Attach vehicle photo or document"
            disabled={!selectedClaimId || uploading}
            onClick={() => fileInputRef.current?.click()}
            style={{ padding: "10px 12px" }}
          >
            <Paperclip size={16} />
          </button>
          <input
            placeholder={
              language === "hi"
                ? "अपना सवाल लिखें या नीचे बोलें..."
                : "Ask about your claim or speak below..."
            }
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
          />
          <button className="primary-btn" type="submit" disabled={sending || !chatInput.trim()}>
            <Send size={15} />
          </button>
        </form>

        {/* Optional editable transcript recorder */}
        {liveMode && (
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <VoiceInput
              language={language}
              onTranscriptSubmit={({ text, language: detectedLang }) =>
                submitChatText(text, detectedLang || language)
              }
            />
          </div>
        )}
        {uploading && <span className="muted mono" style={{ fontSize: 12, display: "block", marginTop: 8 }}>Analyzing photo...</span>}
      </div>

      {claims.length === 0 && (
        <div className="panel" style={{ marginTop: 14, textAlign: "center" }}>
          <p className="muted" style={{ marginBottom: 10 }}>
            No claims yet — just tap <strong>Talk to Saathi (Auto)</strong> above and say{" "}
            <em>"Naya claim darj karo MH12AB1234 bumper dent hua hai"</em>. No forms needed!
          </p>
          <Link className="secondary-btn" to="/app/claims/new" style={{ fontSize: 12 }}>
            Or use manual fallback form
          </Link>
        </div>
      )}
    </div>
  );
}
