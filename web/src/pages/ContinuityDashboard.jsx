import { useCallback, useEffect, useState } from "react";
import {
  MapPin,
  Bike,
  Wrench,
  CreditCard,
  CheckCircle2,
  Navigation,
  AlertCircle,
  Sparkles
} from "lucide-react";
import api from "../api";
import PartnerMap from "../components/PartnerMap";

const RECOVERY_STAGES = [
  { id: "REPORTED", label: "Breakdown Reported" },
  { id: "PARTNER_SELECTED", label: "Partner Selected" },
  { id: "SERVICE_STARTED", label: "Service Started" },
  { id: "VEHICLE_READY", label: "Vehicle Ready" },
  { id: "BACK_TO_EARNING", label: "Back to Earning" }
];

export default function ContinuityDashboard() {
  const [activeTab, setActiveTab] = useState("discover"); // discover | bookings | recovery
  const [showReportForm, setShowReportForm] = useState(false);

  const [cases, setCases] = useState([]);
  const [partners, setPartners] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [activeCaseId, setActiveCaseId] = useState(null);
  const [recovery, setRecovery] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [bookingModal, setBookingModal] = useState(null);

  // Downtime form
  const [issueType, setIssueType] = useState("BREAKDOWN");
  const [vehicleType, setVehicleType] = useState("ELECTRIC_SCOOTER");
  const [description, setDescription] = useState("Bike stopped mid-delivery; need temporary EV and repair.");
  const [lat, setLat] = useState("19.1364");
  const [lon, setLon] = useState("72.8296");
  const [needsTemp, setNeedsTemp] = useState(true);

  // Filters
  const [filterType, setFilterType] = useState("");
  const [maxDistance, setMaxDistance] = useState("50");
  const [maxPrice, setMaxPrice] = useState("1000");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        lat: String(lat),
        lon: String(lon),
        max_distance_km: String(maxDistance),
        max_price: String(maxPrice)
      });
      if (filterType) params.set("partner_type", filterType);

      const [casesRes, partnersRes, bookingsRes] = await Promise.all([
        api.get("/downtime"),
        api.get(`/partners/nearby?${params.toString()}`),
        api.get("/bookings")
      ]);
      const caseList = casesRes.data || [];
      setCases(caseList);
      setPartners(partnersRes.data?.partners || []);
      setBookings(bookingsRes.data || []);
      if (caseList.length > 0 && !activeCaseId) {
        setActiveCaseId(caseList[0].id);
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }, [lat, lon, maxDistance, maxPrice, filterType, activeCaseId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!activeCaseId) {
      setRecovery(null);
      return;
    }
    api
      .get(`/recovery/${activeCaseId}`)
      .then((res) => setRecovery(res.data))
      .catch(() => setRecovery(null));
  }, [activeCaseId, bookings]);

  function useBrowserLocation() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(4));
        setLon(pos.coords.longitude.toFixed(4));
        setFeedback("Location updated from browser.");
      },
      () => setError("Location permission denied; keeping Mumbai coordinates.")
    );
  }

  async function reportDowntime(e) {
    e.preventDefault();
    setError("");
    setFeedback("");
    try {
      const res = await api.post("/downtime", {
        vehicle_type: vehicleType,
        issue_type: issueType,
        description,
        latitude: Number(lat),
        longitude: Number(lon),
        needs_temporary_vehicle: needsTemp
      });
      setActiveCaseId(res.data.id);
      setShowReportForm(false);
      setFeedback("Downtime reported! Best nearby rentals & garages are highlighted below.");
      await loadAll();
    } catch (err) {
      setError(String(err));
    }
  }

  async function bookPartner(partner) {
    setError("");
    setFeedback("");
    try {
      const res = await api.post("/bookings", {
        partner_id: partner.id,
        service_id: partner.service_id,
        downtime_case_id: activeCaseId || null,
        booking_type: partner.partner_type === "GARAGE" ? "REPAIR" : "RENTAL",
        days: 2
      });
      setBookingModal({
        id: res.data.id,
        partnerName: partner.name,
        bookingType: partner.partner_type === "GARAGE" ? "Repair" : "Temporary Vehicle Rental",
        estimatedCost: res.data.estimated_cost,
        status: res.data.status
      });
      await loadAll();
    } catch (err) {
      setError(String(err));
    }
  }

  async function paySimulatedUpi(bookingId) {
    setError("");
    setFeedback("");
    try {
      const res = await api.post("/payments/initiate", { booking_id: bookingId });
      setFeedback(`Simulated Paytm UPI payment recorded (${res.data.booking_status}). ${res.data.disclaimer}`);
      setBookingModal((prev) => (prev && prev.id === bookingId ? { ...prev, status: res.data.booking_status } : prev));
      await loadAll();
    } catch (err) {
      setError(String(err));
    }
  }

  async function advanceRecovery() {
    if (!recovery?.downtime_case) return;
    const ids = RECOVERY_STAGES.map((s) => s.id);
    const idx = ids.indexOf(recovery.downtime_case.status);
    if (idx === -1 || idx >= ids.length - 1) return;
    const next = ids[idx + 1];
    setError("");
    setFeedback("");
    try {
      await api.post(`/recovery/${recovery.downtime_case.id}/events`, {
        next_status: next,
        notes: `Updated to ${next}`
      });
      const recRes = await api.get(`/recovery/${recovery.downtime_case.id}`);
      setRecovery(recRes.data);
      setFeedback(`Recovery Tracker updated to ${next}.`);
      await loadAll();
    } catch (err) {
      setError(String(err));
    }
  }

  if (loading && partners.length === 0 && cases.length === 0) {
    return <p className="muted">Loading Earning Continuity Network...</p>;
  }

  return (
    <div style={{ maxWidth: 1080, margin: "0 auto" }}>
      {/* Clean Paytm Hero Banner */}
      <div className="paytm-hero-card" style={{ marginBottom: 22 }}>
        <div className="paytm-hero-top">
          <div>
            <span className="paytm-eyebrow">SAATHI KAMAI · EARNING CONTINUITY</span>
            <h1 style={{ margin: "6px 0 6px", fontSize: "clamp(24px, 3.5vw, 34px)" }}>
              Back on the Road, Fast
            </h1>
            <p style={{ margin: 0, color: "#d8eeff", fontSize: 14 }}>
              Compare verified demo EV rentals &amp; nearby garages across Mumbai and India.
            </p>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              className="paytm-hero-link"
              style={{ border: 0 }}
              onClick={() => setShowReportForm((v) => !v)}
            >
              <AlertCircle size={15} /> {showReportForm ? "Hide Report Form" : "Report Breakdown"}
            </button>
            <button
              type="button"
              className="paytm-hero-link"
              style={{ border: 0 }}
              onClick={useBrowserLocation}
            >
              <Navigation size={14} /> My Location
            </button>
          </div>
        </div>
      </div>

      {/* Booking Confirmation Pop-Up Modal */}
      {bookingModal && (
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
              maxWidth: 440,
              width: "100%",
              textAlign: "center",
              border: "2px solid #00baf2",
              boxShadow: "0 24px 60px rgba(0, 41, 112, 0.28)"
            }}
          >
            <CheckCircle2 size={46} style={{ color: "#00baf2", margin: "0 auto 12px" }} />
            <h2 style={{ margin: "0 0 8px", color: "#002970" }}>
              {bookingModal.status === "CONFIRMED"
                ? "Booking Confirmed! Thank you"
                : `Your ${bookingModal.bookingType} is booked, thank you!`}
            </h2>
            <p className="muted" style={{ margin: "0 0 14px", fontSize: 14 }}>
              Partner: <strong>{bookingModal.partnerName}</strong> · Estimated: <strong>₹{bookingModal.estimatedCost}</strong>
            </p>
            <div className="mono muted" style={{ fontSize: 11, marginBottom: 18 }}>
              Booking ID: {bookingModal.id.slice(0, 8)} · Status: {bookingModal.status}
            </div>
            <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
              {bookingModal.status === "REQUESTED" && (
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => paySimulatedUpi(bookingModal.id)}
                >
                  Pay ₹{bookingModal.estimatedCost} (Sim. UPI)
                </button>
              )}
              <button type="button" className="secondary-btn" onClick={() => setBookingModal(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {error && <p className="error-text" style={{ marginBottom: 14 }}>{error}</p>}
      {feedback && <p className="ok-text" style={{ marginBottom: 14 }}>{feedback}</p>}

      {/* Collapsible Breakdown Drawer (keeps main screen clean!) */}
      {showReportForm && (
        <div className="panel" style={{ marginBottom: 22 }}>
          <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}>
            <MapPin size={18} style={{ color: "#0077d4" }} />
            Report Vehicle Downtime
          </h2>
          <form onSubmit={reportDowntime}>
            <div className="grid-2" style={{ gap: 14 }}>
              <div className="form-field">
                <label>Issue Type</label>
                <select value={issueType} onChange={(e) => setIssueType(e.target.value)}>
                  <option value="BREAKDOWN">Breakdown</option>
                  <option value="ACCIDENT">Accident</option>
                  <option value="BATTERY_ISSUE">Battery / EV Issue</option>
                  <option value="REPAIR">Routine Repair</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div className="form-field">
                <label>Vehicle Type</label>
                <select value={vehicleType} onChange={(e) => setVehicleType(e.target.value)}>
                  <option value="ELECTRIC_SCOOTER">Electric Scooter</option>
                  <option value="PETROL_SCOOTER">Petrol Two-Wheeler</option>
                </select>
              </div>
            </div>
            <div className="form-field">
              <label>What happened?</label>
              <input value={description} onChange={(e) => setDescription(e.target.value)} required />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14 }}>
                <input type="checkbox" checked={needsTemp} onChange={(e) => setNeedsTemp(e.target.checked)} />
                Need temporary replacement vehicle
              </label>
              <button className="primary-btn" type="submit">Submit &amp; Rank Nearby Partners</button>
            </div>
          </form>
        </div>
      )}

      {/* Clean 3-Tab Navigation */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 20 }}>
        {[
          { id: "discover", label: `Find Rentals & Garages (${partners.length})` },
          { id: "bookings", label: `My Bookings & UPI (${bookings.length})` },
          { id: "recovery", label: `Recovery Tracker (${cases.length})` }
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={activeTab === t.id ? "primary-btn" : "secondary-btn"}
            style={{ padding: "10px 18px", fontSize: 13 }}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Map + Spacious Partner Cards */}
      {activeTab === "discover" && (
        <>
          <div className="panel" style={{ marginBottom: 22, padding: 20 }}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 14 }}>
              <div className="language-selector">
                {[
                  { val: "", label: "All" },
                  { val: "RENTAL", label: "Rentals" },
                  { val: "GARAGE", label: "Garages" }
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    className={filterType === opt.val ? "selected" : ""}
                    onClick={() => setFilterType(opt.val)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <select
                  value={maxDistance}
                  onChange={(e) => setMaxDistance(e.target.value)}
                  style={{ padding: "8px 14px", borderRadius: 999, border: "1px solid #c7dcff", background: "#f5f9ff", color: "#002970", fontWeight: 600, fontSize: 13 }}
                >
                  <option value="15">Within 15 km</option>
                  <option value="50">Mumbai + MMR (50 km)</option>
                  <option value="3000">All India</option>
                </select>
                <select
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  style={{ padding: "8px 14px", borderRadius: 999, border: "1px solid #c7dcff", background: "#f5f9ff", color: "#002970", fontWeight: 600, fontSize: 13 }}
                >
                  <option value="250">Up to ₹250</option>
                  <option value="500">Up to ₹500</option>
                  <option value="1000">Up to ₹1,000</option>
                </select>
              </div>
            </div>

            <PartnerMap
              origin={{ latitude: Number(lat), longitude: Number(lon) }}
              partners={partners}
              height={360}
            />
          </div>

          {partners.length === 0 ? (
            <div className="panel" style={{ textAlign: "center" }}>
              <p className="muted">No demo partners match these filters. Try widening the radius to "Mumbai + MMR" or "All India".</p>
            </div>
          ) : (
            <div className="grid-2">
              {partners.map((p, idx) => (
                <div
                  key={`${p.id}-${p.service_id}`}
                  className="panel"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    gap: 14,
                    borderColor: idx === 0 ? "#00baf2" : "var(--border)"
                  }}
                >
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        {p.partner_type === "RENTAL" ? (
                          <Bike size={18} style={{ color: "#0077d4" }} />
                        ) : (
                          <Wrench size={18} style={{ color: "#e5482b" }} />
                        )}
                        <strong style={{ fontSize: 17, color: "#002970" }}>{p.name}</strong>
                      </div>
                      {idx === 0 ? (
                        <span className="badge" style={{ background: "#00baf2", color: "#fff", borderColor: "#00baf2" }}>
                          <Sparkles size={11} style={{ verticalAlign: "middle", marginRight: 4 }} />
                          Top Pick
                        </span>
                      ) : (
                        <span className="badge">Score {p.recommendationScore}</span>
                      )}
                    </div>

                    <p className="muted" style={{ fontSize: 13, margin: "8px 0 10px" }}>
                      {p.address}
                    </p>

                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, fontSize: 12 }}>
                      <span className="badge">{p.distanceKm} km away</span>
                      <span className="badge">{p.vehicle_type}</span>
                      <span className="badge">{p.available_units} available</span>
                      {p.delivery_available && <span className="badge">Doorstep delivery</span>}
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      paddingTop: 12,
                      borderTop: "1px solid #e6f0ff"
                    }}
                  >
                    <div>
                      <span style={{ fontSize: 22, fontWeight: 800, color: "#002970" }}>
                        ₹{p.price_per_day}
                      </span>
                      <span className="muted" style={{ fontSize: 12 }}> /{p.price_unit.toLowerCase()}</span>
                    </div>
                    <button
                      type="button"
                      className="primary-btn"
                      style={{ padding: "10px 20px", fontSize: 13 }}
                      disabled={p.available_units <= 0}
                      onClick={() => bookPartner(p)}
                    >
                      {p.available_units > 0 ? "Book Now" : "Unavailable"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* TAB 2: Bookings & Simulated Paytm UPI */}
      {activeTab === "bookings" && (
        <div className="panel">
          <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}>
            <CreditCard size={19} style={{ color: "#0077d4" }} />
            Bookings &amp; Paytm UPI (Simulated)
          </h2>
          {bookings.length === 0 ? (
            <p className="muted">No bookings yet. Pick a rental or garage from the Map tab.</p>
          ) : (
            bookings.map((b) => (
              <div key={b.id} className="doc-row" style={{ padding: 16 }}>
                <div>
                  <strong style={{ fontSize: 16, color: "#002970" }}>{b.partner_name}</strong>
                  <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
                    {b.booking_type} · Estimated ₹{b.estimated_cost} · Status: <strong>{b.status}</strong>
                  </div>
                </div>
                {b.status === "REQUESTED" ? (
                  <button
                    type="button"
                    className="primary-btn"
                    style={{ padding: "9px 16px", fontSize: 13 }}
                    onClick={() => paySimulatedUpi(b.id)}
                  >
                    Pay ₹{b.estimated_cost} (Sim. UPI)
                  </button>
                ) : (
                  <span className="badge">
                    <CheckCircle2 size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />
                    {b.status}
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: Recovery Tracker */}
      {activeTab === "recovery" && (
        <div className="panel">
          <h2 style={{ marginTop: 0 }}>Recovery Tracker (Back to Earning)</h2>
          {cases.length > 0 && (
            <select
              value={activeCaseId || ""}
              onChange={(e) => setActiveCaseId(e.target.value)}
              style={{ width: "100%", padding: "11px 14px", borderRadius: 12, border: "1px solid var(--border)", marginBottom: 18 }}
            >
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.issue_type} · {c.status} ({new Date(c.created_at).toLocaleDateString()})
                </option>
              ))}
            </select>
          )}
          {!recovery ? (
            <p className="muted">No downtime case reported yet. Click "Report Breakdown" at the top to start tracking.</p>
          ) : (
            <>
              <div style={{ display: "grid", gap: 10, marginBottom: 18 }}>
                {RECOVERY_STAGES.map((stage, i) => {
                  const ids = RECOVERY_STAGES.map((s) => s.id);
                  const curIdx = ids.indexOf(recovery.downtime_case.status);
                  const done = i <= curIdx;
                  return (
                    <div key={stage.id} className={`journey-pill ${done ? "done" : ""}`} style={{ padding: "12px 16px", fontSize: 13 }}>
                      <strong>{done ? "✓" : `${i + 1}.`}</strong> {stage.label}
                    </div>
                  );
                })}
              </div>
              {recovery.downtime_case.status !== "BACK_TO_EARNING" && (
                <button type="button" className="primary-btn" onClick={advanceRecovery}>
                  Advance to Next Recovery Stage
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
