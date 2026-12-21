import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, RefreshCw, ShieldCheck } from "lucide-react";
import api from "../api";

export default function AuditClaim() {
  const { claimId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get(`/ops/audit/${claimId}`);
      setData(res.data);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, [claimId]);

  useEffect(() => {
    loadAudit();
  }, [loadAudit]);

  return (
    <div>
      <div className="page-heading">
        <div>
          <h1>Claim audit history</h1>
          <p className="mono">Claim ID: {claimId}</p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button className="secondary-btn" onClick={loadAudit} disabled={loading}>
            <RefreshCw size={15} /> {loading ? "Checking..." : "Verify integrity"}
          </button>
          <Link className="secondary-btn" to="/app/ops">
            <ArrowLeft size={15} /> Operations
          </Link>
        </div>
      </div>

      {error && <p className="error-text">{error}</p>}

      {data && (
        <>
          <div className="panel" style={{ marginBottom: 20 }}>
            <ShieldCheck
              size={18}
              style={{
                verticalAlign: "middle",
                marginRight: 8,
                color: data.integrity.ok ? "var(--lime)" : "var(--coral)"
              }}
            />
            <strong>
              {data.integrity.ok ? "Audit chain verified" : "Audit integrity failure"}
            </strong>
            <span className="muted mono" style={{ marginLeft: 12, fontSize: 12 }}>
              {data.integrity.count} entries checked · {data.integrity.message}
            </span>
          </div>

          <div className="panel">
            <h2 style={{ marginTop: 0 }}>Claim audit entries</h2>
            {data.entries.length === 0 ? (
              <p className="muted">No audit entries found for this claim.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Seq</th>
                      <th>Action</th>
                      <th>Actor role</th>
                      <th>Hash</th>
                      <th>Timestamp</th>
                      <th>Payload</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.entries.map((entry) => (
                      <tr key={entry.id}>
                        <td className="mono">{entry.sequence_no}</td>
                        <td className="mono" style={{ color: "var(--lime)" }}>
                          {entry.action}
                        </td>
                        <td>{entry.actor_role}</td>
                        <td className="mono muted">{String(entry.record_hash || "").slice(0, 12)}…</td>
                        <td className="muted">{new Date(entry.created_at).toLocaleString()}</td>
                        <td>
                          <pre style={{ margin: 0, fontSize: 11, whiteSpace: "pre-wrap" }}>
                            {JSON.stringify(entry.payload, null, 2)}
                          </pre>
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
    </div>
  );
}
