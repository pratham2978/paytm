import { useCallback, useEffect, useState } from "react";
import { ShieldAlert, PiggyBank, Umbrella, Landmark, Award, FileCheck2 } from "lucide-react";
import api from "../api";

export default function ProtectionDashboard() {
  const [activeTab, setActiveTab] = useState("shock"); // shock | coverage | benefits
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  // Shock detection
  const [currentIncome, setCurrentIncome] = useState("1500");
  const [p50Income, setP50Income] = useState("4000");
  const [p10Income, setP10Income] = useState("2400");
  const [shockResult, setShockResult] = useState(null);

  // Buffer
  const [payoutInput, setPayoutInput] = useState("4000");

  // Insurance pre-check
  const [waitingPassed, setWaitingPassed] = useState(true);
  const [causeEvidence, setCauseEvidence] = useState(false);
  const [activeDays, setActiveDays] = useState("5");
  const [insResult, setInsResult] = useState(null);

  // Kamai Float
  const [verifiedWeeks, setVerifiedWeeks] = useState("9");
  const [requestedAmount, setRequestedAmount] = useState("6000");
  const [floatResult, setFloatResult] = useState(null);

  // Benefit Finder
  const [age, setAge] = useState("27");
  const [hasBank, setHasBank] = useState(true);
  const [isGig, setIsGig] = useState(true);
  const [benefits, setBenefits] = useState([]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/protection/overview");
      setOverview(res.data);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function runShockCheck(e) {
    e?.preventDefault();
    setError("");
    setFeedback("");
    try {
      const res = await api.post("/shocks/evaluate", {
        current_income: Number(currentIncome),
        p50_income: Number(p50Income),
        p10_income: Number(p10Income)
      });
      setShockResult(res.data?.evaluation);
      setFeedback("Income shock evaluation recorded with a decision receipt.");
      await loadOverview();
    } catch (err) {
      setError(String(err));
    }
  }

  async function addBufferContribution(e) {
    e.preventDefault();
    setError("");
    setFeedback("");
    try {
      const res = await api.post("/buffer/contributions", {
        payout_amount: Number(payoutInput),
        description: `Simulated 5% reserve from ₹${payoutInput} payout`
      });
      setFeedback(`Added ₹${res.data?.contribution} (5%) to simulated savings buffer.`);
      await loadOverview();
    } catch (err) {
      setError(String(err));
    }
  }

  async function runInsuranceCheck(e) {
    e.preventDefault();
    setError("");
    setFeedback("");
    try {
      const res = await api.post("/insurance/assess", {
        current_income: Number(currentIncome),
        p50_income: Number(p50Income),
        waiting_period_passed: waitingPassed,
        cause_evidence_verified: causeEvidence,
        active_days: Number(activeDays)
      });
      setInsResult(res.data?.result);
      setFeedback(`Insurance pre-check: ${res.data?.result?.decision}`);
      await loadOverview();
    } catch (err) {
      setError(String(err));
    }
  }

  async function runFloatCheck(e) {
    e.preventDefault();
    setError("");
    setFeedback("");
    try {
      const res = await api.post("/float/assess", {
        p10_weekly_income: Number(p10Income),
        verified_weeks: Number(verifiedWeeks),
        requested_amount: Number(requestedAmount)
      });
      setFloatResult(res.data?.offer);
      setFeedback(`Kamai Float simulated assessment: ${res.data?.offer?.status}`);
      await loadOverview();
    } catch (err) {
      setError(String(err));
    }
  }

  async function runBenefitFinder(e) {
    e.preventDefault();
    setError("");
    setFeedback("");
    try {
      const res = await api.post("/benefits/match", {
        age: age ? Number(age) : null,
        has_bank_account: hasBank,
        is_gig_worker: isGig
      });
      setBenefits(res.data?.matches || []);
      setFeedback("Benefit Finder checked official scheme criteria.");
      await loadOverview();
    } catch (err) {
      setError(String(err));
    }
  }

  if (loading && !overview) {
    return <p className="muted">Loading Saathi Financial Protection...</p>;
  }

  const buffer = overview?.buffer || { balance: 0, coverageWeeks: 0, weeklyEssentialExpenses: 2000 };
  const receipts = overview?.decision_receipts || [];

  return (
    <div style={{ maxWidth: 1080, margin: "0 auto" }}>
      <div className="paytm-hero-card" style={{ marginBottom: 22 }}>
        <div className="paytm-hero-top">
          <div>
            <span className="paytm-eyebrow">SAATHI KAMAI · FINANCIAL PROTECTION</span>
            <h1 style={{ margin: "6px 0 6px", fontSize: "clamp(24px, 3.5vw, 34px)" }}>
              Shock Shield &amp; Decision Receipts
            </h1>
            <p style={{ margin: 0, color: "#d8eeff", fontSize: 14 }}>
              Detect income drops early, build a 5% buffer, and check eligibility transparently.
            </p>
          </div>
          <span className="paytm-status-pill">SIMULATION · PARTNER APPROVAL</span>
        </div>
      </div>

      {error && <p className="error-text" style={{ marginBottom: 14 }}>{error}</p>}
      {feedback && <p className="ok-text" style={{ marginBottom: 14 }}>{feedback}</p>}

      {/* KPI Strip */}
      <div className="metrics-grid" style={{ marginBottom: 22 }}>
        <div className="metric-card">
          <small>Savings Buffer (Sim.)</small>
          <strong>₹{Number(buffer.balance || 0).toLocaleString("en-IN")}</strong>
          <span className="muted" style={{ fontSize: 11 }}>{buffer.coverageWeeks} weeks cover</span>
        </div>
        <div className="metric-card">
          <small>Latest Shock</small>
          <strong style={{ fontSize: 20, marginTop: 12 }}>
            {shockResult?.status || overview?.recent_shocks?.[0]?.status || "NONE"}
          </strong>
        </div>
        <div className="metric-card">
          <small>Float Limit (Sim.)</small>
          <strong style={{ color: "#0077d4" }}>
            ₹{Number(floatResult?.maximumLimit ?? overview?.float_assessments?.[0]?.suggested_limit ?? 0).toLocaleString("en-IN")}
          </strong>
        </div>
        <div className="metric-card">
          <small>Decision Receipts</small>
          <strong style={{ color: "#00baf2" }}>{receipts.length}</strong>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="paytm-tabs">
        {[
          { id: "shock", label: "Shock & 5% Buffer" },
          { id: "coverage", label: "Insurance & Kamai Float" },
          { id: "benefits", label: `Benefits & Receipts (${receipts.length})` }
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={`paytm-tab-btn ${activeTab === t.id ? "active" : ""}`}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === "shock" && (
        <div className="grid-2">
          <div className="panel">
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
              <div className="icon-badge" style={{ color: "#e5482b", background: "#fff0ed" }}><ShieldAlert size={18} /></div>
              <h2 style={{ margin: 0, fontSize: 19, color: "#002970" }}>Shock Detection Engine</h2>
            </div>
            <form onSubmit={runShockCheck}>
              <div className="grid-2" style={{ gap: 12 }}>
                <div className="form-field">
                  <label>Current Week Income (₹)</label>
                  <input type="number" value={currentIncome} onChange={(e) => setCurrentIncome(e.target.value)} />
                </div>
                <div className="form-field">
                  <label>Normal P50 Income (₹)</label>
                  <input type="number" value={p50Income} onChange={(e) => setP50Income(e.target.value)} />
                </div>
              </div>
              <div className="form-field">
                <label>Lower-End P10 Income (₹)</label>
                <input type="number" value={p10Income} onChange={(e) => setP10Income(e.target.value)} />
              </div>
              <button className="primary-btn" type="submit">Evaluate Income Shock</button>
            </form>
            {shockResult && (
              <div className="doc-row" style={{ marginTop: 14 }}>
                <div>
                  <strong>{shockResult.status}</strong> ({shockResult.severity})
                  <div className="muted" style={{ fontSize: 12 }}>
                    Drop: {shockResult.dropPercentage}% · 60% threshold: ₹{shockResult.thresholdAmount}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="panel">
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
              <div className="icon-badge"><PiggyBank size={18} /></div>
              <h2 style={{ margin: 0, fontSize: 19, color: "#002970" }}>Savings Buffer (5% Rule)</h2>
            </div>
            <p className="muted" style={{ fontSize: 13 }}>
              Simulated reserve ledger: saves 5% of each verified payout. Real withdrawals require an authorized partner.
            </p>
            <form onSubmit={addBufferContribution}>
              <div className="form-field">
                <label>Verified Payout Amount (₹)</label>
                <input type="number" value={payoutInput} onChange={(e) => setPayoutInput(e.target.value)} min="1" />
              </div>
              <button className="primary-btn" type="submit">Add 5% Reserve</button>
            </form>
            <div className="doc-row" style={{ marginTop: 16 }}>
              <span>Simulated Balance</span>
              <strong>₹{buffer.balance} ({buffer.coverageWeeks} weeks)</strong>
            </div>
          </div>
        </div>
      )}

      {activeTab === "coverage" && (
        <div className="grid-2">
          <div className="panel">
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
              <div className="icon-badge"><Umbrella size={18} /></div>
              <h2 style={{ margin: 0, fontSize: 19, color: "#002970" }}>Insurance Pre-Check (Sim.)</h2>
            </div>
            <form onSubmit={runInsuranceCheck}>
              <div className="form-field">
                <label>Verified Active Days (min 5)</label>
                <input type="number" min="0" max="7" value={activeDays} onChange={(e) => setActiveDays(e.target.value)} />
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, fontSize: 14 }}>
                <input type="checkbox" checked={waitingPassed} onChange={(e) => setWaitingPassed(e.target.checked)} />
                Waiting period passed
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16, fontSize: 14 }}>
                <input type="checkbox" checked={causeEvidence} onChange={(e) => setCauseEvidence(e.target.checked)} />
                Cause evidence verified (claim / medical doc)
              </label>
              <button className="primary-btn" type="submit">Check Eligibility</button>
            </form>
            {insResult && (
              <div className="doc-row" style={{ marginTop: 14 }}>
                <div>
                  <strong>{insResult.decision}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>{insResult.disclaimer}</div>
                </div>
              </div>
            )}
          </div>

          <div className="panel">
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
              <div className="icon-badge"><Landmark size={18} /></div>
              <h2 style={{ margin: 0, fontSize: 19, color: "#002970" }}>Kamai Float (Simulated Credit)</h2>
            </div>
            <form onSubmit={runFloatCheck}>
              <div className="grid-2" style={{ gap: 12 }}>
                <div className="form-field">
                  <label>Verified Weeks (min 8)</label>
                  <input type="number" min="0" value={verifiedWeeks} onChange={(e) => setVerifiedWeeks(e.target.value)} />
                </div>
                <div className="form-field">
                  <label>Requested Amount (₹)</label>
                  <input type="number" min="1" value={requestedAmount} onChange={(e) => setRequestedAmount(e.target.value)} />
                </div>
              </div>
              <button className="primary-btn" type="submit">Assess Simulated Offer</button>
            </form>
            {floatResult && (
              <div className="doc-row" style={{ marginTop: 14 }}>
                <div>
                  <strong>{floatResult.status}</strong> — Max ₹{floatResult.maximumLimit} · 12% payout-linked (≈₹{floatResult.weeklyRepaymentExample}/wk on P10)
                  <div className="muted" style={{ fontSize: 12 }}>{floatResult.disclaimer}</div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "benefits" && (
        <div className="grid-2">
          <div className="panel">
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
              <div className="icon-badge"><Award size={18} /></div>
              <h2 style={{ margin: 0, fontSize: 19, color: "#002970" }}>Benefit Finder</h2>
            </div>
            <form onSubmit={runBenefitFinder}>
              <div className="form-field">
                <label>Rider Age</label>
                <input type="number" value={age} onChange={(e) => setAge(e.target.value)} />
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, fontSize: 14 }}>
                <input type="checkbox" checked={hasBank} onChange={(e) => setHasBank(e.target.checked)} />
                Bank account available
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16, fontSize: 14 }}>
                <input type="checkbox" checked={isGig} onChange={(e) => setIsGig(e.target.checked)} />
                Gig / platform worker
              </label>
              <button className="primary-btn" type="submit">Find Eligible Schemes</button>
            </form>
            <div style={{ marginTop: 14 }}>
              {benefits.map((b) => (
                <div key={b.scheme_id} className="doc-row">
                  <div>
                    <strong>{b.scheme_id} — {b.name}</strong>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {b.matched_conditions.join("; ") || "Insufficient info"}
                    </div>
                  </div>
                  <span className="badge">{b.eligibility_status}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="panel">
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
              <div className="icon-badge"><FileCheck2 size={18} /></div>
              <h2 style={{ margin: 0, fontSize: 19, color: "#002970" }}>Decision Receipts</h2>
            </div>
            {receipts.length === 0 ? (
              <p className="muted">Run any assessment to generate a hash-chained Decision Receipt.</p>
            ) : (
              <ul className="timeline-list">
                {receipts.map((r) => (
                  <li key={r.id} className="timeline-item">
                    <strong className="mono">{r.decision_type} · {r.status}</strong>
                    <div style={{ fontSize: 13, marginTop: 4 }}>{r.reason}</div>
                    <div className="muted mono" style={{ fontSize: 11, marginTop: 4 }}>
                      Hash: {r.receipt_hash?.slice(0, 18)}... · Human review required
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
