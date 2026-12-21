import { useEffect, useState } from "react";
import { ShieldCheck, RefreshCw } from "lucide-react";
import api from "../api";

export default function AuditPage() {
  const [logs, setLogs] = useState([]);
  const [verify, setVerify] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function loadAudit() {
    setLoading(true);
    setError("");
    try {
      const [logsRes, verifyRes] = await Promise.all([
        api.get("/audit?limit=50"),
        api.get("/audit/verify")
      ]);
      setLogs(logsRes.data || []);
      setVerify(verifyRes.data);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAudit();
  }, []);

  return (
    <div>
      <div className="page-heading">
        <div>
          <h1>SHA-256 Audit chain</h1>
          <p>Tamper-evident hash-chained log verification from PostgreSQL.</p>
        </div>
        <button className="secondary-btn" onClick={loadAudit}>
          <RefreshCw size={16} /> Re-verify chain
        </button>
      </div>

      {error && <p className="error-text">{error}</p>}

      {verify && (
        <div className="panel" style={{ marginBottom: 20 }}>
          <ShieldCheck
            size={18}
            style={{
              verticalAlign: "middle",
              marginRight: 8,
              color: verify.is_valid ? "var(--lime)" : "var(--coral)"
            }}
          />
          <strong>{verify.is_valid ? "Chain valid" : "Chain integrity failure"}</strong>
          <span className="muted mono" style={{ marginLeft: 12, fontSize: 12 }}>
            checked={verify.checked_count} · {verify.message}
          </span>
        </div>
      )}

      <div className="panel">
        {loading ? (
          <p className="muted">Loading audit logs...</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Action</th>
                  <th>Actor role</th>
                  <th>Entity</th>
                  <th>Hash (prefix)</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((row) => (
                  <tr key={row.id}>
                    <td className="mono">{row.sequence_no}</td>
                    <td className="mono" style={{ color: "var(--lime)" }}>
                      {row.action}
                    </td>
                    <td>{row.actor_role}</td>
                    <td className="muted">{row.entity_type}</td>
                    <td className="mono muted">{String(row.record_hash || "").slice(0, 14)}…</td>
                    <td className="muted">{new Date(row.created_at).toLocaleString()}</td>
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
