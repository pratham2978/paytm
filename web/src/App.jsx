import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  MessageCircle,
  FileText,
  FilePlus2,
  LogOut,
  ShieldCheck,
  History,
  Wallet,
  ShieldAlert,
  Bike,
  LayoutGrid,
  ClipboardCheck,
  Globe2,
  Shield,
  Home
} from "lucide-react";
import { useAuth } from "./AuthContext";

export default function App() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/app/login");
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="app-brand" href="/index.html">
          <span className="brand-mark">p</span>
          <div>
            <strong>Paytm Saathi</strong>
            <small>CLAIMS ASSISTANT</small>
          </div>
        </a>

        <nav className="sidebar-nav">
          <a href="/index.html">
            <Home size={19} />
            Home
          </a>
          {user?.role === "CUSTOMER" ? (
            <>
              <NavLink to="/app/dashboard">
                <MessageCircle size={19} />
                Saathi Chat
              </NavLink>
              <NavLink to="/app/claims">
                <FileText size={19} />
                My claims
              </NavLink>
              <NavLink to="/app/claims/new">
                <FilePlus2 size={19} />
                New claim
              </NavLink>
              <NavLink to="/app/kamai-hub">
                <LayoutGrid size={19} />
                Kamai Hub
              </NavLink>
              <NavLink to="/app/kamai">
                <Wallet size={19} />
                Saathi Kamai
              </NavLink>
              <NavLink to="/app/protection">
                <ShieldAlert size={19} />
                Protection
              </NavLink>
              <NavLink to="/app/continuity">
                <Bike size={19} />
                Continuity
              </NavLink>
              <NavLink to="/app/pilot">
                <ClipboardCheck size={19} />
                Pilot
              </NavLink>
              <NavLink to="/app/security">
                <Shield size={19} />
                Security Centre
              </NavLink>
            </>
          ) : (
            <NavLink to="/app/dashboard">
              <LayoutDashboard size={19} />
              Dashboard
            </NavLink>
          )}

          {(user?.role === "AGENT" || user?.role === "ADMIN") && (
            <>
              <NavLink to="/app/ops">
                <ShieldCheck size={19} />
                Operations
              </NavLink>
              <NavLink to="/app/pilot">
                <ClipboardCheck size={19} />
                Pilot Ops
              </NavLink>
              <NavLink to="/app/network">
                <Globe2 size={19} />
                Network Ops
              </NavLink>
            </>
          )}

          {user?.role === "ADMIN" && (
            <>
              <NavLink to="/app/audit">
                <History size={19} />
                Audit chain
              </NavLink>
              <NavLink to="/app/security">
                <Shield size={19} />
                Security Centre
              </NavLink>
            </>
          )}
        </nav>

        <div className="sidebar-bottom">
          <div className="user-info">
            <div className="user-avatar">
              {user?.email?.[0]?.toUpperCase() || "U"}
            </div>
            <div style={{ minWidth: 0 }}>
              <strong style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                {user?.email || "User"}
              </strong>
              <small>{user?.role}</small>
            </div>
          </div>

          <button className="logout-btn" onClick={handleLogout}>
            <LogOut size={18} />
            Logout
          </button>
        </div>
      </aside>

      <main className="app-content">
        <Outlet />
      </main>
    </div>
  );
}
