import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Send } from "lucide-react";
import api from "../api";

export default function NewClaim() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    policy_number: "MOTOR-COMP-2026",
    vehicle_number: "",
    vehicle_make: "",
    vehicle_model: "",
    incident_date: "",
    incident_location: "",
    incident_summary: "",
    estimated_amount: "",
    priority: "normal"
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const payload = {
        ...form,
        vehicle_number: form.vehicle_number.trim().toUpperCase(),
        incident_date: form.incident_date || undefined,
        estimated_amount: form.estimated_amount ? Number(form.estimated_amount) : undefined
      };
      const res = await api.post("/claims", payload);
      navigate(`/app/claims/${res.data.id}`);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="page-heading">
        <div>
          <h1>New claim</h1>
          <p>Submit claim facts. You can upload photos and documents on the next screen.</p>
        </div>
        <button className="secondary-btn" onClick={() => navigate("/app/dashboard")}>
          <ArrowLeft size={16} /> Back
        </button>
      </div>

      <form className="panel" onSubmit={handleSubmit} style={{ maxWidth: 760 }}>
        <div className="grid-2">
          <div className="form-field">
            <label>Policy number *</label>
            <input
              required
              value={form.policy_number}
              onChange={(e) => updateField("policy_number", e.target.value)}
            />
          </div>
          <div className="form-field">
            <label>Vehicle registration *</label>
            <input
              required
              placeholder="MH12AB1234"
              value={form.vehicle_number}
              onChange={(e) => updateField("vehicle_number", e.target.value)}
            />
          </div>
          <div className="form-field">
            <label>Vehicle make</label>
            <input
              placeholder="Maruti Suzuki"
              value={form.vehicle_make}
              onChange={(e) => updateField("vehicle_make", e.target.value)}
            />
          </div>
          <div className="form-field">
            <label>Vehicle model</label>
            <input
              placeholder="Baleno"
              value={form.vehicle_model}
              onChange={(e) => updateField("vehicle_model", e.target.value)}
            />
          </div>
          <div className="form-field">
            <label>Incident date</label>
            <input
              type="date"
              value={form.incident_date}
              onChange={(e) => updateField("incident_date", e.target.value)}
            />
          </div>
          <div className="form-field">
            <label>Incident location</label>
            <input
              placeholder="Pune, Maharashtra"
              value={form.incident_location}
              onChange={(e) => updateField("incident_location", e.target.value)}
            />
          </div>
          <div className="form-field">
            <label>Estimated repair amount (optional)</label>
            <input
              type="number"
              min="0"
              placeholder="15000"
              value={form.estimated_amount}
              onChange={(e) => updateField("estimated_amount", e.target.value)}
            />
          </div>
          <div className="form-field">
            <label>Priority</label>
            <select
              value={form.priority}
              onChange={(e) => updateField("priority", e.target.value)}
            >
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
        </div>

        <div className="form-field">
          <label>Incident summary *</label>
          <textarea
            rows="4"
            required
            minLength={5}
            placeholder="Describe what happened..."
            value={form.incident_summary}
            onChange={(e) => updateField("incident_summary", e.target.value)}
          />
        </div>

        {error && <p className="error-text">{error}</p>}

        <button className="primary-btn" type="submit" disabled={loading}>
          <Send size={16} />
          {loading ? "Submitting..." : "Submit claim"}
        </button>
      </form>
    </div>
  );
}
