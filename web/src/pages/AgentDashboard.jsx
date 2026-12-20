import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ShieldCheck, ArrowUpRight, History } from "lucide-react";
import api from "../api";

const ALLOWED_NEXT_STATUSES = {
  SUBMITTED: ["DOCUMENT_PENDING", "SURVEY", "CLOSED"],
  DOCUMENT_PENDING: ["SURVEY", "VERIFICATION", "HUMAN_REVIEW", "CLOSED"],
  SURVEY: ["DOCUMENT_PENDING", "VERIFICATION", "HUMAN_REVIEW", "CLOSED"],
  VERIFICATION: ["DOCUMENT_PENDING", "SURVEY", "HUMAN_REVIEW", "UNDER_REVIEW", "CLOSED"],
  HUMAN_REVIEW: ["DOCUMENT_PENDING", "VERIFICATION", "UNDER_REVIEW", "CLOSED"],
  UNDER_REVIEW: ["DOCUMENT_PENDING", "HUMAN_REVIEW", "CLOSED"],
  CLOSED: []
};

export default function AgentDashboard() {
  const [metrics, setMetrics] = useState(null);
  const [claims, setClaims] = useState([]);
  const [selectedClaim, setSelectedClaim] = useState(null);
  const [decision, setDecision] = useState("REQUEST_INFO");
  const [rationale, setRationale] = useState("");
  const [nextStatus, setNextStatus] = useState("");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const loadOps = useCallback(async () => {
    try {
      const [dashRes, claimsRes] = await Promise.all([
        api.get("/ops/dashboard"),
        api.get("/ops/claims")
      ]);
      setMetrics(dashRes.data);
      setClaims(claimsRes.data || []);
    } catch (err) {
      setError(String(err));
    }
  }, []);

  useEffect(() => {
    loadOps();
  }, [loadOps]);

  async function submitReview(e) {
    e.preventDefault();
    if (!selectedClaim) return;
    setError("");
    setFeedback("");
    try {
      const res = await api.post(`/ops/claims/${selectedClaim.id}/review`, {
        decision,
        rationale,
        next_status: nextStatus || undefined
      });
      const updatedStatus = res.data?.claim?.status || selectedClaim.status;
      setFeedback(
        `Review (${decision}) saved for ${selectedClaim.claim_number} — status is now ${updatedStatus}.`
      );
      setRationale("");
      setNextStatus("");
      setSelectedClaim(null);
      await loadOps();
    } catch (err) {
      setError(String(err));
    }
  }

  return (
    <div>
      <div className="page-heading">
        <div>
          <h1>Operations dashboard</h1>
          <p>Human-authorized reviews, assignments, and workflow transitions.</p>
        </div>
      </div>

      {metrics && (
        <div className="metrics-grid">
          <div className="metric-card">
            <small>Total</small>
            <strong>{metrics.total_claims}</strong>
          </div>
          <div className="metric-card">
            <small>Awaiting docs</small>
            <strong style={{ color: "var(--coral)" }}>{metrics.awaiting_documents}</strong>
          </div>
          <div className="metric-card">
            <small>Verification</small>
            <strong style={{ color: "#ffd23a" }}>{metrics.awaiting_verification}</strong>
          </div>
          <div className="metric-card">
            <small>Human review</small>
            <strong style={{ color: "var(--cyan)" }}>{metrics.requiring_human_review}</strong>
          </div>
          <div className="metric-card">
            <small>Closed</small>
            <strong style={{ color: "var(--white)" }}>{metrics.closed_claims}</strong>
          </div>
        </div>
      )}

      {error && <p className="error-text">{error}</p>}
      {feedback && <p className="ok-text">{feedback}</p>}

      <div className="grid-2" style={{ alignItems: "start" }}>
        <div className="panel">
          <h2 style={{ marginTop: 0 }}>Claims queue</h2>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Claim</th>
                  <th>Status</th>
                  <th>Customer</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {claims.map((claim) => (
                  <tr key={claim.id}>
                    <td className="mono">
                      <div>{claim.claim_number}</div>
                      <small className="muted">{claim.vehicle_number}</small>
                    </td>
                    <td>
                      <span className={`badge badge-${claim.status.toLowerCase()}`}>
                        {claim.status}
                      </span>
                    </td>
                    <td>{claim.customer_name || claim.customer_email}</td>
                    <td>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          className="primary-btn"
                          style={{ padding: "7px 12px", fontSize: 12 }}
                          onClick={() => {
                            setSelectedClaim(claim);
                            setNextStatus("");
                            setError("");
                            setFeedback("");
                          }}
                        >
                          Review
                        </button>
                        <Link
                          className="secondary-btn"
                          style={{ padding: "7px 10px" }}
                          title="Claim details"
                          to={`/app/claims/${claim.id}`}
                        >
                          <ArrowUpRight size={14} />
                        </Link>
                        <Link
                          className="secondary-btn"
                          style={{ padding: "7px 10px" }}
                          title="Audit history"
                          to={`/app/claims/${claim.id}/audit`}
                        >
                          <History size={14} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <h2 style={{ marginTop: 0 }}>
            <ShieldCheck size={18} style={{ verticalAlign: "middle", marginRight: 8 }} />
            Human review panel
          </h2>
          {!selectedClaim ? (
            <p className="muted">Select a claim from the queue to record a human review decision.</p>
          ) : (
            <form onSubmit={submitReview}>
              <p className="mono" style={{ color: "var(--lime)" }}>
                {selectedClaim.claim_number} (current: {selectedClaim.status})
              </p>
              <div
                className="mono"
                style={{
                  marginBottom: 14,
                  padding: "8px 10px",
                  borderRadius: 10,
                  background: "var(--ink)",
                  border: "1px solid rgba(0, 186, 242, 0.35)",
                  fontSize: 11
                }}
              >
                <div style={{ color: "var(--cyan)" }}>
                  Paytm UPI Destination: {String(selectedClaim.customer_email || "customer").split("@")[0] === "customer"
                    ? "aarav.sharma@paytm"
                    : `${String(selectedClaim.customer_email || "customer").split("@")[0]}@paytm`} (Demo)
                </div>
                <div className="muted">
                  Settlement Readiness:{" "}
                  {selectedClaim.status === "CLOSED"
                    ? "Ready for Demo Paytm UPI Dispatch"
                    : "Pending Human Agent Sign-off"}
                </div>
              </div>

              <div className="form-field">
                <label>Decision</label>
                <select value={decision} onChange={(e) => setDecision(e.target.value)}>
                  <option value="REQUEST_INFO">REQUEST_INFO</option>
                  <option value="ESCALATE">ESCALATE</option>
                  <option value="APPROVE">APPROVE</option>
                  <option value="REJECT">REJECT</option>
                </select>
              </div>

              <div className="form-field">
                <label>Transition status (only valid next states shown)</label>
                {selectedClaim.status === "CLOSED" ? (
                  <p className="muted" style={{ fontSize: 13, margin: "4px 0 0" }}>
                    This claim is CLOSED (terminal state — status cannot change further).
                  </p>
                ) : (
                  <select value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                    <option value="">Keep current status ({selectedClaim.status})</option>
                    {(ALLOWED_NEXT_STATUSES[selectedClaim.status] || []).map((s) => (
                      <option key={s} value={s}>
                        {selectedClaim.status} → {s}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {error && <p className="error-text" style={{ marginBottom: 10 }}>{error}</p>}

              <div className="form-field">
                <label>Rationale *</label>
                <textarea
                  rows="4"
                  required
                  minLength={3}
                  placeholder="Document the reason for this human decision..."
                  value={rationale}
                  onChange={(e) => setRationale(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", gap: 10 }}>
                <button className="primary-btn" type="submit">
                  Submit review
                </button>
                <button
                  className="secondary-btn"
                  type="button"
                  onClick={() => setSelectedClaim(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
