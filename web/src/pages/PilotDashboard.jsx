import { useCallback, useEffect, useState } from "react";
import { ClipboardCheck, Users, Star, Building2, CheckCircle2 } from "lucide-react";
import api from "../api";
import { useAuth } from "../AuthContext";

export default function PilotDashboard() {
  const { user } = useAuth();
  const isOps = user?.role === "AGENT" || user?.role === "ADMIN";

  const [activeTab, setActiveTab] = useState("rider"); // rider | partners
  const [metrics, setMetrics] = useState(null);
  const [statusData, setStatusData] = useState(null);
  const [partners, setPartners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState("");

  // Partner registration
  const [bizName, setBizName] = useState("");
  const [category, setCategory] = useState("RENTAL");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");

  // Feedback
  const [fbCategory, setFbCategory] = useState("recovery_speed");
  const [rating, setRating] = useState("5");
  const [fbText, setFbText] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [mRes, sRes, pRes] = await Promise.all([
        api.get("/pilot/metrics"),
        api.get("/pilot/status"),
        api.get("/pilot/partners")
      ]);
      setMetrics(mRes.data);
      setStatusData(sRes.data);
      setPartners(pRes.data || []);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function toggleEnrollment(consent) {
    setError("");
    setFeedbackMsg("");
    try {
      await api.post("/pilot/enroll", { consent_given: consent, consent_version: "pilot-v1" });
      setFeedbackMsg(consent ? "Enrolled in Saathi Kamai Pilot." : "Pilot consent withdrawn.");
      await loadAll();
    } catch (err) {
      setError(String(err));
    }
  }

  async function registerPartner(e) {
    e.preventDefault();
    setError("");
    setFeedbackMsg("");
    try {
      await api.post("/pilot/partners", {
        business_name: bizName,
        category,
        contact_phone: phone || null,
        address
      });
      setBizName("");
      setPhone("");
      setAddress("");
      setFeedbackMsg("Partner registered as PENDING_VERIFICATION (UNAVAILABLE until verified).");
      await loadAll();
    } catch (err) {
      setError(String(err));
    }
  }

  async function verifyPartner(id, status) {
    setError("");
    setFeedbackMsg("");
    try {
      await api.patch(`/pilot/partners/${id}/verify`, { verification_status: status });
      setFeedbackMsg(`Partner status updated to ${status}.`);
      await loadAll();
    } catch (err) {
      setError(String(err));
    }
  }

  async function toggleAvailability(id, nextAvail) {
    setError("");
    setFeedbackMsg("");
    try {
      await api.patch(`/pilot/partners/${id}/availability`, { availability_status: nextAvail });
      setFeedbackMsg(`Partner availability updated to ${nextAvail}.`);
      await loadAll();
    } catch (err) {
      setError(String(err));
    }
  }

  async function submitFeedback(e) {
    e.preventDefault();
    setError("");
    setFeedbackMsg("");
    try {
      await api.post("/pilot/feedback", {
        category: fbCategory,
        rating: Number(rating),
        feedback: fbText
      });
      setFbText("");
      setFeedbackMsg("Pilot feedback recorded.");
      await loadAll();
    } catch (err) {
      setError(String(err));
    }
  }

  if (loading && !metrics) {
    return <p className="muted">Loading Pilot Operations...</p>;
  }

  const enrollment = statusData?.enrollment;

  return (
    <div style={{ maxWidth: 1080, margin: "0 auto" }}>
      <div className="paytm-hero-card" style={{ marginBottom: 22 }}>
        <div className="paytm-hero-top">
          <div>
            <span className="paytm-eyebrow">SAATHI KAMAI · REAL-WORLD PILOT</span>
            <h1 style={{ margin: "6px 0 6px", fontSize: "clamp(24px, 3.5vw, 34px)" }}>
              Pilot Operations &amp; Partner Onboarding
            </h1>
            <p style={{ margin: 0, color: "#d8eeff", fontSize: 14 }}>
              Consent-first rider enrollment, manual partner verification, and live pilot outcomes.
            </p>
          </div>
          <span className="paytm-status-pill">
            {enrollment?.status === "ACTIVE" ? "PILOT ENROLLED" : "NOT ENROLLED"}
          </span>
        </div>
      </div>

      {error && <p className="error-text" style={{ marginBottom: 14 }}>{error}</p>}
      {feedbackMsg && <p className="ok-text" style={{ marginBottom: 14 }}>{feedbackMsg}</p>}

      {/* KPI Strip */}
      <div className="metrics-grid" style={{ marginBottom: 22 }}>
        <div className="metric-card">
          <small>Enrolled Riders</small>
          <strong>{metrics?.enrolled_riders ?? "--"}</strong>
        </div>
        <div className="metric-card">
          <small>Verified Partners</small>
          <strong style={{ color: "#0077d4" }}>{metrics?.verified_partners ?? "--"}</strong>
        </div>
        <div className="metric-card">
          <small>Confirmed Bookings</small>
          <strong>{metrics?.confirmed_bookings ?? "--"}</strong>
        </div>
        <div className="metric-card">
          <small>Avg Recovery (hrs)</small>
          <strong style={{ color: "#00baf2" }}>{metrics?.avg_recovery_hours ?? "--"}</strong>
        </div>
        <div className="metric-card">
          <small>Avg Rider Rating</small>
          <strong>{metrics?.avg_rating ?? "--"}</strong>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="paytm-tabs">
        {[
          { id: "rider", label: "Rider Enrollment & Feedback" },
          { id: "partners", label: `Partner Onboarding (${partners.length})` }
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

      {activeTab === "rider" && (
        <div className="grid-2">
          <div className="panel">
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
              <div className="icon-badge"><Users size={18} /></div>
              <h2 style={{ margin: 0, fontSize: 19, color: "#002970" }}>Pilot Enrollment &amp; Consent</h2>
            </div>
            <p className="muted" style={{ fontSize: 14, marginBottom: 18 }}>
              Status: <strong>{enrollment?.status || "NOT_ENROLLED"}</strong> · Version: {enrollment?.consent_version || "pilot-v1"}
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button type="button" className="primary-btn" onClick={() => toggleEnrollment(true)}>
                Enroll with Consent
              </button>
              <button type="button" className="danger-btn" onClick={() => toggleEnrollment(false)}>
                Withdraw Consent
              </button>
            </div>
          </div>

          <div className="panel">
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
              <div className="icon-badge"><Star size={18} /></div>
              <h2 style={{ margin: 0, fontSize: 19, color: "#002970" }}>Submit Pilot Feedback</h2>
            </div>
            <form onSubmit={submitFeedback}>
              <div className="grid-2" style={{ gap: 12 }}>
                <div className="form-field">
                  <label>Category</label>
                  <select value={fbCategory} onChange={(e) => setFbCategory(e.target.value)}>
                    <option value="recovery_speed">Recovery Speed</option>
                    <option value="income_passport">Income Passport</option>
                    <option value="partner_quality">Partner Quality</option>
                  </select>
                </div>
                <div className="form-field">
                  <label>Rating (1–5)</label>
                  <select value={rating} onChange={(e) => setRating(e.target.value)}>
                    <option value="5">5 — Very helpful</option>
                    <option value="4">4 — Helpful</option>
                    <option value="3">3 — Okay</option>
                    <option value="2">2 — Needs work</option>
                    <option value="1">1 — Poor</option>
                  </select>
                </div>
              </div>
              <div className="form-field">
                <label>Comments</label>
                <input value={fbText} onChange={(e) => setFbText(e.target.value)} placeholder="What worked or failed?" />
              </div>
              <button className="primary-btn" type="submit">Submit Feedback</button>
            </form>
          </div>
        </div>
      )}

      {activeTab === "partners" && (
        <div className="grid-2">
          <div className="panel">
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
              <div className="icon-badge"><Building2 size={18} /></div>
              <h2 style={{ margin: 0, fontSize: 19, color: "#002970" }}>Onboard Real Partner</h2>
            </div>
            <form onSubmit={registerPartner}>
              <div className="form-field">
                <label>Business Name</label>
                <input value={bizName} onChange={(e) => setBizName(e.target.value)} required placeholder="e.g. Metro EV Rentals" />
              </div>
              <div className="grid-2" style={{ gap: 12 }}>
                <div className="form-field">
                  <label>Category</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="RENTAL">Rental</option>
                    <option value="GARAGE">Garage</option>
                  </select>
                </div>
                <div className="form-field">
                  <label>Contact Phone</label>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+9198..." />
                </div>
              </div>
              <div className="form-field">
                <label>Address</label>
                <input value={address} onChange={(e) => setAddress(e.target.value)} required placeholder="Shop address & city" />
              </div>
              <button className="primary-btn" type="submit">Register Partner</button>
            </form>
          </div>

          <div className="panel">
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
              <div className="icon-badge"><ClipboardCheck size={18} /></div>
              <h2 style={{ margin: 0, fontSize: 19, color: "#002970" }}>Onboarded Partners</h2>
            </div>
            {partners.length === 0 ? (
              <p className="muted">No real pilot partners onboarded yet.</p>
            ) : (
              partners.map((p) => (
                <div key={p.id} className="doc-row">
                  <div>
                    <strong>{p.business_name}</strong> ({p.category})
                    <div className="muted" style={{ fontSize: 12 }}>{p.address}</div>
                    <div className="mono" style={{ fontSize: 11, marginTop: 4 }}>
                      {p.verification_status} · {p.availability_status}
                    </div>
                  </div>
                  {isOps && (
                    <div style={{ display: "flex", gap: 8 }}>
                      {p.verification_status !== "VERIFIED" ? (
                        <button
                          type="button"
                          className="primary-btn"
                          style={{ padding: "6px 12px", fontSize: 12 }}
                          onClick={() => verifyPartner(p.id, "VERIFIED")}
                        >
                          <CheckCircle2 size={13} /> Verify
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="secondary-btn"
                          style={{ padding: "6px 12px", fontSize: 12 }}
                          onClick={() =>
                            toggleAvailability(
                              p.id,
                              p.availability_status === "AVAILABLE" ? "UNAVAILABLE" : "AVAILABLE"
                            )
                          }
                        >
                          Set {p.availability_status === "AVAILABLE" ? "UNAVAILABLE" : "AVAILABLE"}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
