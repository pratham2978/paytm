import { useState } from "react";
import { Bot, Receipt, CloudRain, Volume2 } from "lucide-react";
import api from "../api";

export default function KamaiAiLab({ language = "hi" }) {
  // 1. Money Doctor
  const [question, setQuestion] = useState(
    "बारिश से 4 दिन डिलीवरी बंद रही और ₹4,000 बाइक रिपेयर चाहिए, क्या करूं?"
  );
  const [doctorPlan, setDoctorPlan] = useState(null);
  const [loadingDoctor, setLoadingDoctor] = useState(false);

  // 2. Mechanic Bill Auditor
  const [billText, setBillText] = useState(
    "Clutch plate Rs 3500, Engine oil Rs 1200, Brake shoe Rs 900, Labour Rs 2500, Total Rs 8100"
  );
  const [billFile, setBillFile] = useState(null);
  const [billAudit, setBillAudit] = useState(null);
  const [loadingBill, setLoadingBill] = useState(false);

  // 3. City Shock Radar
  const [city, setCity] = useState("Mumbai");
  const [radar, setRadar] = useState(null);
  const [loadingRadar, setLoadingRadar] = useState(false);

  const [error, setError] = useState("");

  async function askMoneyDoctor(e) {
    e.preventDefault();
    setLoadingDoctor(true);
    setError("");
    try {
      const res = await api.post("/kamai/ai/money-doctor", { question, language });
      setDoctorPlan(res.data);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoadingDoctor(false);
    }
  }

  async function speakSummary(text) {
    if (!text) return;
    try {
      const res = await api.post("/voice/speak", { text, language });
      if (res.data?.audio_base64) {
        const audio = new Audio(`data:${res.data.mime_type || "audio/wav"};base64,${res.data.audio_base64}`);
        await audio.play();
        return;
      }
    } catch {
      // fallback
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = language === "hi" ? "hi-IN" : "en-IN";
      window.speechSynthesis.speak(u);
    }
  }

  async function runBillAudit(e) {
    e.preventDefault();
    setLoadingBill(true);
    setError("");
    try {
      const fd = new FormData();
      if (billFile) fd.append("file", billFile);
      fd.append("bill_text", billText);
      const res = await api.post("/kamai/ai/audit-bill", fd, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      setBillAudit(res.data);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoadingBill(false);
    }
  }

  async function runShockRadar(e) {
    e.preventDefault();
    setLoadingRadar(true);
    setError("");
    try {
      const res = await api.post("/kamai/ai/shock-radar", { city });
      setRadar(res.data);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoadingRadar(false);
    }
  }

  return (
    <div>
      {error && <p className="error-text" style={{ marginBottom: 14 }}>{error}</p>}

      <div className="grid-2" style={{ marginBottom: 22 }}>
        {/* 1. AI Money Doctor */}
        <div className="panel">
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
            <div className="icon-badge"><Bot size={18} /></div>
            <div>
              <h2 style={{ margin: 0, fontSize: 19, color: "#002970" }}>AI Money Doctor (4-Pillar BFSI)</h2>
              <span className="muted" style={{ fontSize: 12 }}>Groq LLM + Live Income Passport + Sarvam Voice</span>
            </div>
          </div>

          <form onSubmit={askMoneyDoctor}>
            <div className="form-field">
              <label>Describe your situation (Hindi / English)</label>
              <textarea
                rows="3"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                required
              />
            </div>
            <button className="primary-btn" type="submit" disabled={loadingDoctor}>
              {loadingDoctor ? "Analyzing..." : "Generate 4-Pillar BFSI Plan"}
            </button>
          </form>

          {doctorPlan && (
            <div style={{ marginTop: 16, display: "grid", gap: 8 }}>
              <div className="doc-row"><strong>Payments:</strong><span>{doctorPlan.payments_action}</span></div>
              <div className="doc-row"><strong>Savings:</strong><span>{doctorPlan.savings_action}</span></div>
              <div className="doc-row"><strong>Insurance:</strong><span>{doctorPlan.insurance_action}</span></div>
              <div className="doc-row"><strong>Credit:</strong><span>{doctorPlan.credit_action}</span></div>
              {doctorPlan.debt_trap_warning && (
                <div className="doc-row" style={{ borderColor: "#ffb4a3", background: "#fff2ef", color: "#9f230e" }}>
                  <strong>Debt-Trap Guard:</strong><span>{doctorPlan.debt_trap_warning}</span>
                </div>
              )}
              <button
                type="button"
                className="secondary-btn"
                style={{ padding: "8px 14px", fontSize: 12 }}
                onClick={() => speakSummary(doctorPlan.voice_summary)}
              >
                <Volume2 size={14} /> Listen Voice Summary
              </button>
            </div>
          )}
        </div>

        {/* 2. Mechanic Bill & Overcharge Auditor */}
        <div className="panel">
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
            <div className="icon-badge" style={{ color: "#e5482b", background: "#fff0ed" }}><Receipt size={18} /></div>
            <div>
              <h2 style={{ margin: 0, fontSize: 19, color: "#002970" }}>AI Mechanic Bill Auditor</h2>
              <span className="muted" style={{ fontSize: 12 }}>OCR + Groq Overcharge &amp; Fraud Check</span>
            </div>
          </div>

          <form onSubmit={runBillAudit}>
            <div className="form-field">
              <label>Upload Bill Photo (optional)</label>
              <input type="file" accept="image/*" onChange={(e) => setBillFile(e.target.files?.[0] || null)} />
            </div>
            <div className="form-field">
              <label>Or Paste Mechanic Estimate / Bill Items</label>
              <textarea rows="3" value={billText} onChange={(e) => setBillText(e.target.value)} />
            </div>
            <button className="primary-btn" type="submit" disabled={loadingBill}>
              {loadingBill ? "Auditing..." : "Audit Repair Bill"}
            </button>
          </form>

          {billAudit && (
            <div style={{ marginTop: 16 }}>
              <div className="doc-row">
                <strong>Overcharge Risk</strong>
                <span className="badge">{billAudit.risk_level}</span>
              </div>
              {billAudit.flagged_items?.length > 0 && (
                <div className="doc-row" style={{ display: "block" }}>
                  <strong>Flagged Items:</strong>
                  {billAudit.flagged_items.map((item) => (
                    <div key={item} className="muted" style={{ fontSize: 12, marginTop: 4 }}>• {item}</div>
                  ))}
                </div>
              )}
              <div className="muted" style={{ fontSize: 13 }}>{billAudit.advice}</div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Predictive City Shock Radar */}
      <div className="panel">
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div className="icon-badge"><CloudRain size={18} /></div>
            <div>
              <h2 style={{ margin: 0, fontSize: 19, color: "#002970" }}>Predictive City Weather Shock Radar</h2>
              <span className="muted" style={{ fontSize: 12 }}>Live Open-Meteo 7-day forecast + Gig Income Shock Risk</span>
            </div>
          </div>

          <form onSubmit={runShockRadar} style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              style={{ padding: "9px 14px", borderRadius: 999, border: "1px solid #c7dcff", background: "#f5f9ff", color: "#002970", fontWeight: 600 }}
            >
              <option value="Mumbai">Mumbai</option>
              <option value="Kalyan-Dombivli">Kalyan-Dombivli</option>
              <option value="Thane">Thane</option>
              <option value="Pune">Pune</option>
              <option value="Delhi">Delhi</option>
              <option value="Bengaluru">Bengaluru</option>
            </select>
            <button className="primary-btn" type="submit" disabled={loadingRadar}>
              {loadingRadar ? "Scanning..." : "Scan 7-Day Risk"}
            </button>
          </form>
        </div>

        {radar && (
          <div className="metrics-grid" style={{ marginBottom: 0 }}>
            <div className="metric-card">
              <small>Shock Risk</small>
              <strong style={{ color: radar.shock_risk_level === "HIGH" ? "#e5482b" : "#0077d4" }}>
                {radar.shock_risk_level}
              </strong>
              <span className="muted" style={{ fontSize: 11 }}>Score: {radar.risk_score}/100</span>
            </div>
            <div className="metric-card">
              <small>Rainy Days (7d)</small>
              <strong>{radar.rain_days_next_7d}</strong>
              <span className="muted" style={{ fontSize: 11 }}>Max {radar.max_rain_mm} mm</span>
            </div>
            <div className="metric-card">
              <small>Predicted Drop</small>
              <strong style={{ color: "#00baf2" }}>{radar.predicted_income_drop_pct}%</strong>
              <span className="muted" style={{ fontSize: 11 }}>{radar.weather_source}</span>
            </div>
            <div className="metric-card">
              <small>AI Action</small>
              <div style={{ fontSize: 13, marginTop: 8, color: "#002970" }}>{radar.recommendation}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
