import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, Upload, Wallet, TrendingUp, CheckCircle2, AlertTriangle } from "lucide-react";
import api from "../api";

export default function KamaiDashboard() {
  const [activeTab, setActiveTab] = useState("upload"); // upload | profile | analytics
  const [passport, setPassport] = useState(null);
  const [payouts, setPayouts] = useState([]);
  const [forecast, setForecast] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [upiModal, setUpiModal] = useState(null);

  // Rider profile & consent
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [consentGiven, setConsentGiven] = useState(false);

  // Add platform
  const [platformInput, setPlatformInput] = useState("swiggy");

  // Upload payout
  const [uploadPlatform, setUploadPlatform] = useState("swiggy");
  const [uploadDate, setUploadDate] = useState(new Date().toISOString().slice(0, 10));
  const [uploadAmount, setUploadAmount] = useState("5000");
  const [uploadFile, setUploadFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  // Import UPI transaction
  const [upiAmount, setUpiAmount] = useState("5000");
  const [upiDate, setUpiDate] = useState(new Date().toISOString().slice(0, 10));
  const [upiDesc, setUpiDesc] = useState("Swiggy Weekly Payout NEFT/UPI");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [passRes, payRes, foreRes, histRes] = await Promise.all([
        api.get("/income/passport"),
        api.get("/payouts"),
        api.get("/income/forecast"),
        api.get("/verification/history")
      ]);
      const pData = passRes.data;
      setPassport(pData);
      setPayouts(payRes.data || []);
      setForecast(foreRes.data || null);
      setHistory(histRes.data || []);
      if (pData?.rider) {
        setFullName(pData.rider.full_name || "");
        setPhone(pData.rider.phone || "");
        setConsentGiven(Boolean(pData.rider.consent_given));
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function saveProfile(e) {
    e.preventDefault();
    setError("");
    setFeedback("");
    try {
      await api.post("/riders/profile", {
        full_name: fullName || "Rider",
        phone: phone || null,
        preferred_language: "hi",
        consent_given: consentGiven
      });
      setFeedback(
        consentGiven
          ? "Rider profile & income consent saved."
          : "Consent revoked — uploads paused until consent is granted."
      );
      await loadAll();
    } catch (err) {
      setError(String(err));
    }
  }

  async function addPlatform(e) {
    e.preventDefault();
    setError("");
    setFeedback("");
    try {
      await api.post("/income/sources", { platform_name: platformInput });
      setFeedback(`Added earning platform: ${platformInput}`);
      await loadAll();
    } catch (err) {
      setError(String(err));
    }
  }

  async function handleUploadPayout(e) {
    e.preventDefault();
    if (!uploadFile) {
      setError("Please select a payout screenshot image.");
      return;
    }
    setUploading(true);
    setError("");
    setFeedback("");
    try {
      const fd = new FormData();
      fd.append("file", uploadFile);
      fd.append("platform_name", uploadPlatform);
      fd.append("payout_date", uploadDate);
      if (uploadAmount) fd.append("net_amount", uploadAmount);
      const res = await api.post("/payouts/upload", fd, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      setUploadFile(null);
      setFeedback(
        `Screenshot extracted (${res.data?.record?.platform_name}, ₹${res.data?.record?.net_amount}). Now click Reconcile UPI.`
      );
      await loadAll();
    } catch (err) {
      setError(String(err));
    } finally {
      setUploading(false);
    }
  }

  async function handleImportUpi(e) {
    e.preventDefault();
    setError("");
    setFeedback("");
    try {
      const res = await api.post("/upi/transactions", {
        amount: Number(upiAmount),
        transaction_date: `${upiDate}T12:00:00Z`,
        sender_description: upiDesc,
        transaction_reference: `UPI-${Date.now()}`
      });
      const autoMatched = Boolean(res.data?.auto_reconciled);
      setFeedback(
        autoMatched
          ? `UPI credit of ₹${upiAmount} matched! Verified Income & 5% Savings Buffer updated.`
          : `UPI credit of ₹${upiAmount} imported for reconciliation.`
      );
      setUpiModal({
        amount: upiAmount,
        date: upiDate,
        description: upiDesc,
        autoMatched
      });
      await loadAll();
    } catch (err) {
      setError(String(err));
    }
  }

  async function handleReconcile(payoutId) {
    setError("");
    setFeedback("");
    try {
      const res = await api.post(`/payouts/${payoutId}/reconcile`);
      setFeedback(`Reconciliation: ${res.data?.status} — ${res.data?.reason}`);
      await loadAll();
    } catch (err) {
      setError(String(err));
    }
  }

  if (loading && !passport) {
    return <p className="muted">Loading Saathi Kamai Income Passport...</p>;
  }

  const summary = passport?.summary || { verified_income: 0, unverified_income: 0, active_days: null };
  const platforms = Object.entries(passport?.by_platform || {});

  return (
    <div style={{ maxWidth: 1080, margin: "0 auto" }}>
      <div className="paytm-hero-card" style={{ marginBottom: 22 }}>
        <div className="paytm-hero-top">
          <div>
            <span className="paytm-eyebrow">SAATHI KAMAI · INCOME INTELLIGENCE</span>
            <h1 style={{ margin: "6px 0 6px", fontSize: "clamp(24px, 3.5vw, 34px)" }}>
              Gig Worker Income Passport
            </h1>
            <p style={{ margin: 0, color: "#d8eeff", fontSize: 14 }}>
              Extract weekly payouts, verify against UPI credits, and track your earnings history.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span className="paytm-status-pill">
              {consentGiven ? "CONSENT ACTIVE" : "CONSENT REQUIRED"}
            </span>
            <button
              type="button"
              className="paytm-hero-link"
              style={{ border: 0 }}
              onClick={async () => {
                try {
                  const res = await api.get("/income/passport/export");
                  const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `Saathi-Kamai-Income-Statement-${new Date().toISOString().slice(0, 10)}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                } catch (err) {
                  setError(String(err));
                }
              }}
            >
              Export Statement
            </button>
          </div>
        </div>
      </div>

      {error && <p className="error-text" style={{ marginBottom: 14 }}>{error}</p>}
      {feedback && <p className="ok-text" style={{ marginBottom: 14 }}>{feedback}</p>}

      {upiModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 29, 77, 0.55)",
            display: "grid",
            placeItems: "center",
            padding: 20,
            zIndex: 1000
          }}
        >
          <div
            className="panel"
            style={{
              maxWidth: 430,
              width: "100%",
              textAlign: "center",
              border: "2px solid #00baf2",
              boxShadow: "0 24px 60px rgba(0, 41, 112, 0.28)"
            }}
          >
            <CheckCircle2 size={44} style={{ color: "#00baf2", margin: "0 auto 12px" }} />
            <h2 style={{ margin: "0 0 8px", color: "#002970" }}>
              {upiModal.autoMatched ? "UPI Matched & Income Verified!" : "UPI Credit Imported!"}
            </h2>
            <p className="muted" style={{ margin: "0 0 12px", fontSize: 14 }}>
              <strong>₹{Number(upiModal.amount).toLocaleString("en-IN")}</strong> ({upiModal.description}) on{" "}
              <span className="mono">{upiModal.date}</span>{" "}
              {upiModal.autoMatched
                ? "matched your uploaded payout and updated Verified Income."
                : "is ready for matching."}
            </p>
            <p style={{ fontSize: 13, color: "#0077d4", margin: "0 0 18px", fontWeight: 600 }}>
              {upiModal.autoMatched
                ? "Verified Income & 5% Savings Buffer have been updated automatically!"
                : "Next: Click \"Reconcile UPI\" in the Payout Records table below to verify your income."}
            </p>
            <button
              type="button"
              className="primary-btn"
              onClick={() => setUpiModal(null)}
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Clean KPI Cards */}
      <div className="metrics-grid" style={{ marginBottom: 22 }}>
        <div className="metric-card">
          <small>Verified Income</small>
          <strong>₹{Number(summary.verified_income || 0).toLocaleString("en-IN")}</strong>
        </div>
        <div className="metric-card">
          <small>Unverified / Pending</small>
          <strong style={{ color: "#0077d4" }}>
            ₹{Number(summary.unverified_income || 0).toLocaleString("en-IN")}
          </strong>
        </div>
        <div className="metric-card">
          <small>Active Working Days</small>
          <strong style={{ fontSize: 18, marginTop: 14 }}>
            {summary.active_days ?? "Unavailable"}
          </strong>
          <span className="muted" style={{ fontSize: 11 }}>Requires service dates</span>
        </div>
        <div className="metric-card">
          <small>P50 Forecast (Exp.)</small>
          <strong style={{ color: "#00baf2" }}>
            ₹{Number(forecast?.p50 || 0).toLocaleString("en-IN")}
          </strong>
          <span className="muted" style={{ fontSize: 11 }}>
            P10 ₹{forecast?.p10 || 0} – P90 ₹{forecast?.p90 || 0}
          </span>
        </div>
      </div>

      {/* Clean Segmented Tabs */}
      <div className="paytm-tabs">
        {[
          { id: "upload", label: `Upload & Reconcile (${payouts.length})` },
          { id: "profile", label: "Profile & Platforms" },
          { id: "analytics", label: "Analytics & Forecast" }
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

      {/* TAB 1: Upload & Reconcile */}
      {activeTab === "upload" && (
        <>
          <div className="grid-2" style={{ marginBottom: 22 }}>
            <div className="panel">
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
                <div className="icon-badge"><Upload size={18} /></div>
                <h2 style={{ margin: 0, fontSize: 19, color: "#002970" }}>Upload Payout Screenshot</h2>
              </div>
              <form onSubmit={handleUploadPayout}>
                <div className="grid-2" style={{ gap: 12 }}>
                  <div className="form-field">
                    <label>Platform</label>
                    <select value={uploadPlatform} onChange={(e) => setUploadPlatform(e.target.value)}>
                      <option value="swiggy">Swiggy</option>
                      <option value="zomato">Zomato</option>
                      <option value="blinkit">Blinkit</option>
                      <option value="uber">Uber</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label>Payout Date</label>
                    <input type="date" value={uploadDate} onChange={(e) => setUploadDate(e.target.value)} />
                  </div>
                </div>
                <div className="form-field">
                  <label>Fallback Net Amount (INR)</label>
                  <input type="number" value={uploadAmount} onChange={(e) => setUploadAmount(e.target.value)} min="0" />
                </div>
                <div className="form-field">
                  <label>Screenshot File (PNG / JPG)</label>
                  <input type="file" accept="image/*" onChange={(e) => setUploadFile(e.target.files?.[0] || null)} />
                </div>
                <button className="primary-btn" type="submit" disabled={uploading || !consentGiven}>
                  {uploading ? "Extracting..." : "Upload & Extract Payout"}
                </button>
                {!consentGiven && (
                  <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>
                    Enable consent in the "Profile &amp; Platforms" tab first.
                  </p>
                )}
              </form>
            </div>

            <div className="panel">
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
                <div className="icon-badge"><Wallet size={18} /></div>
                <h2 style={{ margin: 0, fontSize: 19, color: "#002970" }}>Import UPI Credit</h2>
              </div>
              <form onSubmit={handleImportUpi}>
                <div className="grid-2" style={{ gap: 12 }}>
                  <div className="form-field">
                    <label>Amount (₹)</label>
                    <input type="number" value={upiAmount} onChange={(e) => setUpiAmount(e.target.value)} />
                  </div>
                  <div className="form-field">
                    <label>Credit Date</label>
                    <input type="date" value={upiDate} onChange={(e) => setUpiDate(e.target.value)} />
                  </div>
                </div>
                <div className="form-field">
                  <label>Sender Description</label>
                  <input value={upiDesc} onChange={(e) => setUpiDesc(e.target.value)} />
                </div>
                <button className="secondary-btn" type="submit">Import UPI Credit</button>
              </form>
            </div>
          </div>

          <div className="panel">
            <h2 style={{ marginTop: 0, fontSize: 19, color: "#002970" }}>Payout Records &amp; Reconciliation</h2>
            {payouts.length === 0 ? (
              <p className="muted">Upload a payout screenshot above to see extracted records.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Platform</th>
                      <th>Date</th>
                      <th>Net Amount</th>
                      <th>Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {payouts.map((p) => (
                      <tr key={p.id}>
                        <td style={{ textTransform: "capitalize", fontWeight: 700 }}>{p.platform_name}</td>
                        <td className="mono">{p.payout_date || "N/A"}</td>
                        <td className="mono">₹{p.net_amount}</td>
                        <td>
                          <span className="badge">
                            {p.status === "verified" ? (
                              <><CheckCircle2 size={11} style={{ verticalAlign: "middle", marginRight: 4 }} />verified</>
                            ) : (
                              <><AlertTriangle size={11} style={{ verticalAlign: "middle", marginRight: 4 }} />{p.status}</>
                            )}
                          </span>
                        </td>
                        <td>
                          {p.status !== "verified" && (
                            <button
                              type="button"
                              className="secondary-btn"
                              style={{ padding: "6px 12px", fontSize: 12 }}
                              onClick={() => handleReconcile(p.id)}
                            >
                              Reconcile UPI
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* TAB 2: Profile & Platforms */}
      {activeTab === "profile" && (
        <div className="grid-2">
          <div className="panel">
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
              <div className="icon-badge"><ShieldCheck size={18} /></div>
              <h2 style={{ margin: 0, fontSize: 19, color: "#002970" }}>Rider Profile &amp; Consent</h2>
            </div>
            <form onSubmit={saveProfile}>
              <div className="form-field">
                <label>Full Name</label>
                <input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              </div>
              <div className="form-field">
                <label>Phone</label>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+919000000001" />
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16, fontSize: 14 }}>
                <input type="checkbox" checked={consentGiven} onChange={(e) => setConsentGiven(e.target.checked)} />
                I consent to income screenshot &amp; UPI verification processing
              </label>
              <button className="primary-btn" type="submit">Save Profile &amp; Consent</button>
            </form>
          </div>

          <div className="panel">
            <h2 style={{ marginTop: 0, fontSize: 19, color: "#002970" }}>Connected Platforms</h2>
            <form onSubmit={addPlatform}>
              <div className="form-field">
                <label>Select Gig Platform</label>
                <select value={platformInput} onChange={(e) => setPlatformInput(e.target.value)}>
                  <option value="swiggy">Swiggy</option>
                  <option value="zomato">Zomato</option>
                  <option value="blinkit">Blinkit</option>
                  <option value="uber">Uber</option>
                  <option value="rapido">Rapido</option>
                </select>
              </div>
              <button className="secondary-btn" type="submit">Add Platform</button>
            </form>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 18 }}>
              {(passport?.sources || []).map((s) => (
                <span key={s.id} className="badge">{s.platform_name}</span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Analytics & Forecast */}
      {activeTab === "analytics" && (
        <>
          <div className="grid-2" style={{ marginBottom: 22 }}>
            <div className="panel">
              <h2 style={{ marginTop: 0, fontSize: 19, color: "#002970" }}>Platform Breakdown</h2>
              {platforms.length === 0 ? (
                <p className="muted">No payout records uploaded yet.</p>
              ) : (
                platforms.map(([plat, vals]) => (
                  <div key={plat} className="doc-row">
                    <strong style={{ textTransform: "capitalize" }}>{plat}</strong>
                    <div className="mono" style={{ fontSize: 12 }}>
                      Verified: ₹{vals.verified} · Unverified: ₹{vals.unverified}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="panel">
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <div className="icon-badge"><TrendingUp size={18} /></div>
                <h2 style={{ margin: 0, fontSize: 19, color: "#002970" }}>Income Forecast (Experimental)</h2>
              </div>
              <p className="muted" style={{ fontSize: 13 }}>
                Model: <span className="mono">{forecast?.model_version || "baseline"}</span>
              </p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
                <div className="doc-row"><span>P10</span><strong>₹{forecast?.p10 || 0}</strong></div>
                <div className="doc-row"><span>P50</span><strong>₹{forecast?.p50 || 0}</strong></div>
                <div className="doc-row"><span>P90</span><strong>₹{forecast?.p90 || 0}</strong></div>
              </div>
            </div>
          </div>

          <div className="panel">
            <h2 style={{ marginTop: 0, fontSize: 19, color: "#002970" }}>Verification History</h2>
            {history.length === 0 ? (
              <p className="muted">No reconciliation logs yet.</p>
            ) : (
              <ul className="timeline-list">
                {history.map((h) => (
                  <li key={h.id} className="timeline-item">
                    <strong className="mono">{h.verification_status}</strong> — {h.reason}
                    <div className="muted mono" style={{ fontSize: 11, marginTop: 4 }}>
                      {h.platform_name} · ₹{h.net_amount} · {new Date(h.created_at).toLocaleString()}
                    </div>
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
