import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Wallet,
  ShieldAlert,
  Bike,
  HeartHandshake,
  Landmark,
  RefreshCw,
  CheckCircle2,
  Volume2,
  Square
} from "lucide-react";
import api from "../api";
import KamaiAiLab from "../components/KamaiAiLab";

export default function UnifiedKamaiDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [briefLang, setBriefLang] = useState("hi");
  const [speaking, setSpeaking] = useState(false);
  const [hubTab, setHubTab] = useState("overview"); // overview | ai-lab

  const loadUnified = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/kamai/unified");
      setData(res.data);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUnified();
  }, [loadUnified]);

  async function listenKamaiBrief() {
    if (speaking) {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const ver = Number(data?.income?.verified_income || 0);
    const buf = Number(data?.financial_health?.buffer_balance || 0);
    const shock = data?.financial_health?.latest_shock?.status || "NORMAL";
    const text =
      briefLang === "hi"
        ? `नमस्ते! Paytm Saathi Kamai ब्रीफ: आपके Income Passport में ₹${ver} सत्यापित कमाई है, सेविंग्स बफर में ₹${buf} सुरक्षित हैं, और वर्तमान शॉक स्थिति ${shock} है।`
        : `Namaste! Paytm Saathi Kamai brief: Your Income Passport shows ₹${ver} in verified earnings, ₹${buf} in your savings buffer, and your current shock status is ${shock}.`;

    setSpeaking(true);
    try {
      const res = await api.post("/voice/speak", { text, language: briefLang });
      const b64 = res.data?.audio_base64;
      if (b64) {
        const audio = new Audio(`data:${res.data?.mime_type || "audio/wav"};base64,${b64}`);
        audio.onended = () => setSpeaking(false);
        audio.onerror = () => setSpeaking(false);
        await audio.play();
        return;
      }
    } catch {
      // Fall back to browser speechSynthesis
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = briefLang === "hi" ? "hi-IN" : "en-IN";
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utter);
    } else {
      setSpeaking(false);
    }
  }

  if (loading && !data) {
    return <p className="muted">Loading Unified Saathi Kamai Hub...</p>;
  }

  const income = data?.income || {};
  const health = data?.financial_health || {};
  const protection = data?.protection || {};
  const credit = data?.credit || {};
  const mobility = data?.mobility || {};
  const recovery = data?.recovery || {};
  const receipts = data?.recent_receipts || [];

  return (
    <div style={{ maxWidth: 1080, margin: "0 auto" }}>
      <div className="paytm-hero-card" style={{ marginBottom: 24 }}>
        <div className="paytm-hero-top">
          <div>
            <span className="paytm-eyebrow">SAATHI KAMAI · UNIFIED RIDER HUB</span>
            <h1 style={{ margin: "6px 0 6px", fontSize: "clamp(24px, 3.5vw, 34px)" }}>
              Know. Protect. Keep Earning.
            </h1>
            <p style={{ margin: 0, color: "#d8eeff", fontSize: 14 }}>
              Your complete gig-worker financial &amp; mobility overview in one place.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <select
              value={briefLang}
              onChange={(e) => setBriefLang(e.target.value)}
              className="paytm-claim-select"
              aria-label="Brief language"
            >
              <option value="hi">हिंदी</option>
              <option value="en">English</option>
            </select>
            <button
              type="button"
              className="paytm-hero-link"
              style={{ border: 0 }}
              onClick={listenKamaiBrief}
            >
              {speaking ? <><Square size={13} /> Stop Brief</> : <><Volume2 size={14} /> Listen Kamai Brief</>}
            </button>
            <button
              type="button"
              className="paytm-hero-link"
              style={{ border: 0 }}
              onClick={loadUnified}
            >
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </div>
      </div>

      {error && <p className="error-text" style={{ marginBottom: 14 }}>{error}</p>}

      <div className="paytm-tabs">
        <button
          type="button"
          className={`paytm-tab-btn ${hubTab === "overview" ? "active" : ""}`}
          onClick={() => setHubTab("overview")}
        >
          6-Pillar Overview
        </button>
        <button
          type="button"
          className={`paytm-tab-btn ${hubTab === "ai-lab" ? "active" : ""}`}
          onClick={() => setHubTab("ai-lab")}
        >
          AI Money Doctor, Bill Auditor &amp; Shock Radar
        </button>
      </div>

      {hubTab === "ai-lab" ? (
        <KamaiAiLab language={briefLang} />
      ) : (
      <>
      {/* Clean 3x2 Bento Grid */}
      <div className="bento-grid">
        <div className="panel" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div className="icon-badge"><Wallet size={18} /></div>
              <strong style={{ fontSize: 16, color: "#002970" }}>Income Passport</strong>
            </div>
            <Link to="/app/kamai" className="secondary-btn" style={{ padding: "5px 10px", fontSize: 12 }}>
              Open <ArrowUpRight size={13} />
            </Link>
          </div>
          <div>
            <div style={{ fontSize: 30, fontWeight: 800, color: "#002970" }}>
              ₹{Number(income.verified_income || 0).toLocaleString("en-IN")}
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
              Pending: ₹{Number(income.unverified_income || 0).toLocaleString("en-IN")} · {(income.platforms || []).join(", ") || "No platforms"}
            </div>
          </div>
        </div>

        <div className="panel" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div className="icon-badge"><ShieldAlert size={18} /></div>
              <strong style={{ fontSize: 16, color: "#002970" }}>Savings &amp; Shock</strong>
            </div>
            <Link to="/app/protection" className="secondary-btn" style={{ padding: "5px 10px", fontSize: 12 }}>
              Open <ArrowUpRight size={13} />
            </Link>
          </div>
          <div>
            <div style={{ fontSize: 30, fontWeight: 800, color: "#0077d4" }}>
              ₹{Number(health.buffer_balance || 0).toLocaleString("en-IN")}
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
              5% Buffer · Shock: <strong>{health.latest_shock?.status || "NONE"}</strong>
            </div>
          </div>
        </div>

        <div className="panel" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div className="icon-badge"><HeartHandshake size={18} /></div>
              <strong style={{ fontSize: 16, color: "#002970" }}>Protection</strong>
            </div>
            <Link to="/app/dashboard" className="secondary-btn" style={{ padding: "5px 10px", fontSize: 12 }}>
              Claims <ArrowUpRight size={13} />
            </Link>
          </div>
          <div>
            <span className="badge" style={{ fontSize: 12 }}>
              {protection.latest_insurance_assessment?.eligibility_status || "NOT_ASSESSED"}
            </span>
            <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
              Voice claims &amp; pause-not-lapse pre-checks
            </div>
          </div>
        </div>

        <div className="panel" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div className="icon-badge"><Landmark size={18} /></div>
            <strong style={{ fontSize: 16, color: "#002970" }}>Kamai Float (Sim.)</strong>
          </div>
          <div>
            <div style={{ fontSize: 28, fontWeight: 800, color: "#002970" }}>
              ₹{Number(credit.latest_float_assessment?.suggested_limit || 0).toLocaleString("en-IN")}
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
              {credit.latest_float_assessment?.status || "NOT_ASSESSED"} · Illustrative only
            </div>
          </div>
        </div>

        <div className="panel" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div className="icon-badge"><Bike size={18} /></div>
              <strong style={{ fontSize: 16, color: "#002970" }}>Mobility</strong>
            </div>
            <Link to="/app/continuity" className="secondary-btn" style={{ padding: "5px 10px", fontSize: 12 }}>
              Map <ArrowUpRight size={13} />
            </Link>
          </div>
          <div>
            {mobility.active_booking ? (
              <>
                <strong style={{ color: "#002970", fontSize: 15 }}>{mobility.active_booking.partner_name}</strong>
                <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  {mobility.active_booking.booking_type} · {mobility.active_booking.status}
                </div>
              </>
            ) : (
              <div className="muted" style={{ fontSize: 13 }}>No active rental or garage booking.</div>
            )}
          </div>
        </div>

        <div className="panel" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div className="icon-badge"><CheckCircle2 size={18} /></div>
            <strong style={{ fontSize: 16, color: "#002970" }}>Recovery Status</strong>
          </div>
          <div>
            {recovery.latest_downtime_case ? (
              <>
                <span className="badge">{recovery.latest_downtime_case.status}</span>
                <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
                  Case: {recovery.latest_downtime_case.issue_type}
                </div>
              </>
            ) : (
              <div className="muted" style={{ fontSize: 13 }}>All clear — no downtime reported.</div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Decision Receipts */}
      <div className="panel">
        <h2 style={{ marginTop: 0, fontSize: 18, color: "#002970" }}>Recent Decision Receipts</h2>
        {receipts.length === 0 ? (
          <p className="muted">No decision receipts recorded yet.</p>
        ) : (
          <ul className="timeline-list">
            {receipts.map((r) => (
              <li key={r.id} className="timeline-item">
                <strong className="mono">{r.decision_type} · {r.status}</strong>
                <div style={{ fontSize: 13, marginTop: 4 }}>{r.reason}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
      </>
      )}
    </div>
  );
}
