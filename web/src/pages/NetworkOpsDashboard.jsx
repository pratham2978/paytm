import { useCallback, useEffect, useState } from "react";
import { Globe2, Zap, Activity, Calculator } from "lucide-react";
import api from "../api";

export default function NetworkOpsDashboard() {
  const [data, setData] = useState(null);
  const [city, setCity] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  // Unit economics calculator
  const [revPerBooking, setRevPerBooking] = useState("75");
  const [costPerBooking, setCostPerBooking] = useState("30");

  const loadOps = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const q = city ? `?city=${encodeURIComponent(city)}` : "";
      const res = await api.get(`/network/operations${q}`);
      setData(res.data);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, [city]);

  useEffect(() => {
    loadOps();
  }, [loadOps]);

  async function runAutomationSweep() {
    setError("");
    setFeedback("");
    try {
      const res = await api.post("/network/automation/run");
      setFeedback(
        `Automation sweep completed (stale inventory >24h: ${res.data?.stale_inventory_count ?? 0}).`
      );
      await loadOps();
    } catch (err) {
      setError(String(err));
    }
  }

  if (loading && !data) {
    return <p className="muted">Loading Network Operations...</p>;
  }

  const counts = data?.counts || {};
  const metrics = data?.metrics || {};
  const scorecards = data?.partner_scorecards || [];
  const cities = data?.cities || [];
  const autoEvents = data?.automation_events || [];
  const contribution = (Number(revPerBooking || 0) - Number(costPerBooking || 0)).toFixed(2);

  return (
    <div style={{ maxWidth: 1080, margin: "0 auto" }}>
      <div className="paytm-hero-card">
        <div className="paytm-hero-top">
          <div>
            <span className="paytm-eyebrow">SAATHI KAMAI · PHASE 6 NETWORK OPERATIONS &amp; SCALE</span>
            <h1 style={{ margin: "6px 0 4px", fontSize: "clamp(24px, 3.5vw, 34px)" }}>
              Multi-City Network Operations
            </h1>
            <p style={{ margin: 0, color: "#d8eeff", fontSize: 14 }}>
              City-wise partner scorecards, fulfilment &amp; recovery rates, unit economics, and automated sweeps.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="paytm-claim-select"
            >
              <option value="">All Cities</option>
              {cities.map((c) => (
                <option key={c.code} value={c.name}>
                  Stage {c.stage}: {c.name}
                </option>
              ))}
            </select>
            <button type="button" className="paytm-hero-link" style={{ border: 0 }} onClick={runAutomationSweep}>
              <Zap size={14} /> Run Automation Sweep
            </button>
          </div>
        </div>
      </div>

      {error && <p className="error-text" style={{ marginBottom: 12 }}>{error}</p>}
      {feedback && <p className="ok-text" style={{ marginBottom: 12 }}>{feedback}</p>}

      {/* KPIs */}
      <div className="metrics-grid">
        <div className="metric-card">
          <small>Active Riders</small>
          <strong>{counts.active_riders ?? "--"}</strong>
        </div>
        <div className="metric-card">
          <small>Active Partners</small>
          <strong style={{ color: "#0077d4" }}>{counts.active_partners ?? "--"}</strong>
        </div>
        <div className="metric-card">
          <small>Completed / Confirmed</small>
          <strong>{counts.completed_bookings ?? "--"}</strong>
        </div>
        <div className="metric-card">
          <small>Fulfilment Rate</small>
          <strong style={{ color: "#00baf2" }}>
            {metrics.partner_fulfilment_rate_pct !== null && metrics.partner_fulfilment_rate_pct !== undefined
              ? `${metrics.partner_fulfilment_rate_pct}%`
              : "--"}
          </strong>
        </div>
        <div className="metric-card">
          <small>Verification Success</small>
          <strong>
            {metrics.verification_success_pct !== null && metrics.verification_success_pct !== undefined
              ? `${metrics.verification_success_pct}%`
              : "--"}
          </strong>
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: 20 }}>
        {/* Multi-City Rollout */}
        <div className="panel">
          <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}>
            <Globe2 size={19} style={{ color: "#0077d4" }} />
            Multi-City Rollout Stages
          </h2>
          {cities.map((c) => (
            <div key={c.code} className="doc-row">
              <div>
                <strong>Stage {c.stage} — {c.name}</strong> ({c.state})
              </div>
              <span className="badge">{c.active ? "ACTIVE" : "PLANNED"}</span>
            </div>
          ))}
        </div>

        {/* Unit Economics Calculator */}
        <div className="panel">
          <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}>
            <Calculator size={19} style={{ color: "#0077d4" }} />
            Unit Economics (Contribution / Booking)
          </h2>
          <div className="grid-2" style={{ gap: 10 }}>
            <div className="form-field">
              <label>Revenue / Booking (₹)</label>
              <input type="number" value={revPerBooking} onChange={(e) => setRevPerBooking(e.target.value)} />
            </div>
            <div className="form-field">
              <label>Variable Cost / Booking (₹)</label>
              <input type="number" value={costPerBooking} onChange={(e) => setCostPerBooking(e.target.value)} />
            </div>
          </div>
          <div className="doc-row">
            <span>Contribution per booking (Revenue − Variable Cost)</span>
            <strong className="mono" style={{ color: Number(contribution) >= 0 ? "#0077d4" : "#e5482b" }}>
              ₹{contribution}
            </strong>
          </div>
        </div>
      </div>

      {/* Partner Scorecards */}
      <div className="panel" style={{ marginBottom: 20 }}>
        <h2 style={{ marginTop: 0 }}>Partner Performance Scorecards</h2>
        {scorecards.length === 0 ? (
          <p className="muted">No active partners in this city filter.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Partner</th>
                  <th>City</th>
                  <th>Fulfilment</th>
                  <th>Cancellations</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {scorecards.map((s) => (
                  <tr key={s.partner_id}>
                    <td>
                      <strong>{s.name}</strong> ({s.partner_type})
                      {s.is_demo && <span className="muted"> · Demo</span>}
                    </td>
                    <td>{s.city}</td>
                    <td className="mono">{s.fulfilmentRate}%</td>
                    <td className="mono">{s.cancellationRate}%</td>
                    <td><span className="badge">{s.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Automation Events */}
      <div className="panel">
        <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}>
          <Activity size={19} style={{ color: "#0077d4" }} />
          Idempotent Automation Events
        </h2>
        {autoEvents.length === 0 ? (
          <p className="muted">No automation sweeps recorded yet. Click "Run Automation Sweep" above.</p>
        ) : (
          <ul className="timeline-list">
            {autoEvents.map((ev) => (
              <li key={ev.id} className="timeline-item">
                <strong className="mono">{ev.trigger_type}</strong> — {ev.action_taken}
                <div className="muted mono" style={{ fontSize: 11, marginTop: 3 }}>
                  Key: {ev.idempotency_key} · {new Date(ev.created_at).toLocaleString()}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
