import { useCallback, useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  ArrowLeft,
  Upload,
  ExternalLink,
  Trash2,
  Send
} from "lucide-react";
import api from "../api";
import { downloadSettlementCertificate } from "../utils/settlementCertificate";
import { useAuth } from "../AuthContext";
import { createSaathiSocket } from "../socket";
import VoiceInput from "../components/VoiceInput";
import SpeechPlayer from "../components/SpeechPlayer";
import ClaimProgress from "../components/claims/ClaimProgress";
import LanguageSelector from "../components/claims/LanguageSelector";

const DOC_TYPES = [
  "rc_book",
  "driving_license",
  "policy_copy",
  "fir",
  "damage_photo",
  "number_plate_photo",
  "repair_estimate",
  "other"
];

export default function ClaimDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const [claim, setClaim] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [docType, setDocType] = useState("damage_photo");
  const [file, setFile] = useState(null);
  const [uploadMsg, setUploadMsg] = useState("");
  const [latestVerification, setLatestVerification] = useState(null);
  const [error, setError] = useState("");

  // Chat & voice state
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [language, setLanguage] = useState("hi");
  const [sending, setSending] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [claimRes, timelineRes, docsRes] = await Promise.all([
        api.get(`/claims/${id}`),
        api.get(`/claims/${id}/timeline`),
        api.get(`/claims/${id}/documents`)
      ]);
      setClaim(claimRes.data);
      setTimeline(timelineRes.data || []);
      setDocuments(docsRes.data || []);
    } catch (err) {
      setError(String(err));
    }
  }, [id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Socket.IO live claim updates
  useEffect(() => {
    const socket = createSaathiSocket();
    if (!socket) return undefined;

    socket.on("connect", () => {
      socket.emit("claim:join", id);
    });
    socket.on("claim:updated", loadAll);
    socket.on("claim:status_changed", loadAll);
    socket.on("document:uploaded", loadAll);
    socket.on("review:submitted", loadAll);
    socket.on("verification:done", (payload) => {
      setLatestVerification(payload);
      loadAll();
    });

    return () => {
      socket.emit("claim:leave", id);
      socket.disconnect();
    };
  }, [id, loadAll]);

  async function ensureSession() {
    if (sessionId) return sessionId;
    const res = await api.post("/chat/sessions", {
      claim_id: id,
      channel: "web",
      language
    });
    setSessionId(res.data.id);
    return res.data.id;
  }

  async function submitChatText(text, langOverride) {
    const clean = (text || "").trim();
    if (!clean) return;
    setSending(true);
    setError("");
    try {
      const sid = await ensureSession();
      const res = await api.post(`/chat/sessions/${sid}/messages`, {
        message_text: clean,
        language: langOverride || language
      });
      setMessages((prev) => [
        ...prev,
        res.data.user_message,
        res.data.assistant_message
      ]);
      setChatInput("");
    } catch (err) {
      setError(String(err));
      throw err;
    } finally {
      setSending(false);
    }
  }

  async function handleSendMessage(e) {
    e.preventDefault();
    if (!chatInput.trim()) return;
    await submitChatText(chatInput, language).catch(() => {});
  }

  async function handleUploadDocument(e) {
    e.preventDefault();
    if (!file) return;
    setUploadMsg("Uploading to private storage...");
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("doc_type", docType);
      const res = await api.post(`/claims/${id}/documents`, fd, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      if (res.data && res.data.verification) {
        setLatestVerification(res.data.verification);
      }
      setFile(null);
      setUploadMsg("Document uploaded and logged.");
      loadAll();
    } catch (err) {
      setUploadMsg("");
      setError(String(err));
    }
  }

  async function handleOpenSignedUrl(docId) {
    try {
      const res = await api.get(`/documents/${docId}/url`);
      window.open(res.data.signed_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(String(err));
    }
  }

  async function handleDeleteDoc(docId) {
    try {
      await api.delete(`/documents/${docId}`);
      loadAll();
    } catch (err) {
      setError(String(err));
    }
  }

  if (!claim && !error) {
    return <p className="muted">Loading claim details...</p>;
  }

  return (
    <div>
      <div className="page-heading">
        <div>
          <h1 className="mono">{claim?.claim_number || "Claim"}</h1>
          <p>
            Vehicle: <strong>{claim?.vehicle_number}</strong> · Policy:{" "}
            <span className="mono">{claim?.policy_number}</span>
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          {claim && (
            <span className={`badge badge-${claim.status.toLowerCase()}`}>
              {claim.status}
            </span>
          )}
          <Link className="secondary-btn" to="/app/dashboard">
            <ArrowLeft size={16} /> Back
          </Link>
        </div>
      </div>

      {error && <p className="error-text" style={{ marginBottom: 16 }}>{error}</p>}

      {claim && (
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 10 }}>
            <LanguageSelector
              value={language === "hi" ? "hi" : "en"}
              onChange={(lang) => setLanguage(lang)}
            />
          </div>
          <ClaimProgress claim={claim} language={language === "hi" ? "hi" : "en"} />
          {claim.status === "CLOSED" && (
            <div
              className="panel"
              style={{
                marginTop: 16,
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
                <h3 style={{ margin: "4px 0", fontSize: 18, color: "#002970" }}>
                  ₹{Number(claim.estimated_amount || 15000).toLocaleString("en-IN")} approved for Paytm UPI (aarav.sharma@paytm)
                </h3>
                <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                  Claim {claim.claim_number} ({claim.vehicle_number}) is human-approved &amp; locked in the SHA-256 audit chain.
                </p>
              </div>
              <button
                type="button"
                className="primary-btn"
                style={{ padding: "10px 18px", fontSize: 13 }}
                onClick={() => downloadSettlementCertificate(claim)}
              >
                Download Certificate
              </button>
            </div>
          )}
        </div>
      )}

      <div className="grid-2">
        {/* Documents */}
        <div className="panel">
          <h2 style={{ marginTop: 0 }}>Documents &amp; photos</h2>
          <form onSubmit={handleUploadDocument} style={{ marginBottom: 18 }}>
            <div className="form-field">
              <label>Document type</label>
              <select value={docType} onChange={(e) => setDocType(e.target.value)}>
                {DOC_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label>File (JPEG, PNG, WebP, PDF · max 10 MB)</label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </div>
            <button className="primary-btn" type="submit" disabled={!file}>
              <Upload size={16} /> Upload document
            </button>
            {uploadMsg && <p className="ok-text">{uploadMsg}</p>}
          </form>

          {latestVerification && (
            <div
              className="doc-row"
              style={{
                flexDirection: "column",
                alignItems: "flex-start",
                borderColor:
                  latestVerification.decision === "ACCEPT_FOR_VERIFICATION"
                    ? "var(--lime)"
                    : latestVerification.decision === "RETAKE"
                    ? "var(--coral)"
                    : "var(--cyan)"
              }}
            >
              <div style={{ display: "flex", gap: 8, alignItems: "center", width: "100%", justifyContent: "space-between" }}>
                <strong className="mono" style={{ fontSize: 12 }}>
                  Photo verification result
                </strong>
                <span className="badge">{latestVerification.decision}</span>
              </div>
              <p className="muted" style={{ fontSize: 13, margin: "4px 0" }}>
                {latestVerification.reason}
              </p>
              {latestVerification.scores && (
                <div className="mono muted" style={{ fontSize: 11 }}>
                  Q={latestVerification.scores.quality} · Blur={latestVerification.scores.blur} · Bright={latestVerification.scores.brightness} · Res={latestVerification.scores.resolution}
                </div>
              )}
              {latestVerification.ocr && latestVerification.gemini && (
                <div className="mono muted" style={{ fontSize: 11 }}>
                  OCR: {latestVerification.ocr.plate || "—"} ({latestVerification.ocr.confidence}) · Gemini: {latestVerification.gemini.plate || "—"}
                </div>
              )}
            </div>
          )}

          {documents.length === 0 ? (
            <p className="muted">No documents uploaded yet.</p>
          ) : (
            documents.map((doc) => (
              <div className="doc-row" key={doc.id}>
                <div>
                  <strong>{doc.original_filename}</strong>
                  <div className="muted mono" style={{ fontSize: 11 }}>
                    {doc.doc_type} · {doc.verification_status}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    className="secondary-btn"
                    type="button"
                    onClick={() => handleOpenSignedUrl(doc.id)}
                  >
                    <ExternalLink size={14} /> View
                  </button>
                  {(user?.role === "ADMIN" || doc.uploaded_by === user?.id) && (
                    <button
                      className="danger-btn"
                      type="button"
                      onClick={() => handleDeleteDoc(doc.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Multilingual AI Assistant & Voice */}
        <div className="panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <h2 style={{ marginTop: 0 }}>Saathi Assistant</h2>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              style={{
                background: "var(--ink)",
                color: "var(--white)",
                border: "1px solid var(--border)",
                borderRadius: 999,
                padding: "6px 12px"
              }}
            >
              <option value="hi">हिन्दी</option>
              <option value="mr">मराठी</option>
              <option value="en">English</option>
            </select>
          </div>
          <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
            Retrieves live claim status from PostgreSQL. AI never approves or rejects claims.
          </p>

          <div className="chat-box">
            {messages.length === 0 && (
              <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                Ask: &ldquo;Mera claim kaha tak pahucha?&rdquo; or &ldquo;Which documents are required?&rdquo;
              </p>
            )}
            {messages.map((m) => (
              <div
                key={m.id}
                className={`chat-bubble ${m.sender === "assistant" ? "assistant" : "user"}`}
              >
                <div>{m.message_text}</div>
                {m.sender === "assistant" && (
                  <SpeechPlayer
                    text={m.message_text}
                    language={m.language || language}
                  />
                )}
              </div>
            ))}
          </div>

          <form className="chat-composer" onSubmit={handleSendMessage}>
            <input
              placeholder="Type your message..."
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
            />
            <button className="primary-btn" type="submit" disabled={sending}>
              <Send size={15} />
            </button>
          </form>
          <VoiceInput
            language={language}
            onTranscriptSubmit={({ text, language: detectedLang }) =>
              submitChatText(text, detectedLang || language)
            }
          />
        </div>
      </div>

      {/* Timeline */}
      <div className="panel" style={{ marginTop: 20 }}>
        <h2 style={{ marginTop: 0 }}>Claim timeline</h2>
        {timeline.length === 0 ? (
          <p className="muted">No events recorded yet.</p>
        ) : (
          <ul className="timeline-list">
            {timeline.map((ev) => (
              <li className="timeline-item" key={ev.id}>
                <div className="mono" style={{ fontSize: 12, color: "var(--lime)" }}>
                  {ev.event_type} · {new Date(ev.created_at).toLocaleString()}
                </div>
                <div style={{ marginTop: 4 }}>{ev.note || `${ev.from_status || "START"} → ${ev.to_status}`}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
