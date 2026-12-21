import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FilePlus2, ArrowUpRight } from "lucide-react";
import api from "../api";

export default function Dashboard() {
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api
      .get("/claims")
      .then((res) => {
        if (active) setClaims(res.data || []);
      })
      .catch((err) => {
        if (active) setError(String(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      <div className="page-heading">
        <div>
          <h1>Your claims</h1>
          <p>Live status directly from PostgreSQL. Human agents handle all final decisions.</p>
        </div>
        <Link className="primary-btn" to="/app/claims/new">
          <FilePlus2 size={18} />
          New claim
        </Link>
      </div>

      <div className="metrics-grid">
        <div className="metric-card">
          <small>Total claims</small>
          <strong>{claims.length}</strong>
        </div>
        <div className="metric-card">
          <small>Pending docs</small>
          <strong style={{ color: "var(--coral)" }}>
            {claims.filter((c) => c.status === "DOCUMENT_PENDING").length}
          </strong>
        </div>
        <div className="metric-card">
          <small>In review</small>
          <strong style={{ color: "var(--cyan)" }}>
            {claims.filter((c) =>
              ["SURVEY", "VERIFICATION", "HUMAN_REVIEW", "UNDER_REVIEW"].includes(c.status)
            ).length}
          </strong>
        </div>
        <div className="metric-card">
          <small>Closed</small>
          <strong style={{ color: "var(--white)" }}>
            {claims.filter((c) => c.status === "CLOSED").length}
          </strong>
        </div>
      </div>

      <div className="panel">
        {loading && <p className="muted">Loading claims...</p>}
        {error && <p className="error-text">{error}</p>}
        {!loading && !error && claims.length === 0 && (
          <p className="muted">No claims yet. Click &ldquo;New claim&rdquo; to submit your first claim.</p>
        )}

        {!loading && claims.length > 0 && (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Claim Ref</th>
                  <th>Vehicle</th>
                  <th>Policy</th>
                  <th>Status</th>
                  <th>Updated</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {claims.map((claim) => (
                  <tr key={claim.id}>
                    <td className="mono">{claim.claim_number}</td>
                    <td>{claim.vehicle_number}</td>
                    <td className="mono muted">{claim.policy_number}</td>
                    <td>
                      <span className={`badge badge-${claim.status.toLowerCase()}`}>
                        {claim.status}
                      </span>
                    </td>
                    <td className="muted">
                      {new Date(claim.updated_at || claim.created_at).toLocaleDateString()}
                    </td>
                    <td>
                      <Link className="secondary-btn" to={`/app/claims/${claim.id}`}>
                        Open <ArrowUpRight size={15} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
