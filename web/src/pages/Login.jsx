import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, ArrowRight } from "lucide-react";
import { useAuth } from "../AuthContext";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(email.trim(), password);
      navigate("/app/dashboard", { replace: true });
    } catch (err) {
      setError(typeof err === "string" ? err : "Invalid credentials.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="app-brand" style={{ padding: 0, marginBottom: 24 }}>
          <span className="brand-mark">p</span>
          <div>
            <strong>Paytm Saathi</strong>
            <small>CLAIMS ASSISTANT</small>
          </div>
        </div>

        <h1 style={{ margin: "0 0 8px", fontSize: 32, letterSpacing: "-0.04em" }}>
          Sign in
        </h1>
        <p className="muted" style={{ margin: "0 0 24px", fontSize: 15 }}>
          Use your customer, agent, or admin account to access live claims.
        </p>

        <form onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="email">Email address</label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              placeholder="customer@saathi.demo"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && <p className="error-text">{error}</p>}

          <button className="primary-btn" style={{ width: "100%", marginTop: 8 }} disabled={loading}>
            {loading ? "Signing in..." : "Sign in"}
            <ArrowRight size={17} />
          </button>
        </form>

        <div
          style={{
            marginTop: 22,
            paddingTop: 16,
            borderTop: "1px solid var(--border)",
            fontSize: 12
          }}
          className="muted mono"
        >
          <ShieldCheck size={14} style={{ verticalAlign: "middle", marginRight: 6 }} />
          Seeded accounts: customer@saathi.demo · agent@saathi.demo · admin@saathi.demo
        </div>

        <p style={{ marginTop: 14, textAlign: "center", fontSize: 13 }}>
          <a href="/index.html" className="muted" style={{ textDecoration: "underline" }}>
            ← Back to Bharosa landing page
          </a>
        </p>
      </div>
    </div>
  );
}
