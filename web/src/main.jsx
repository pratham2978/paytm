import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./AuthContext";
import App from "./App";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import ConversationHome from "./pages/ConversationHome";
import NewClaim from "./pages/NewClaim";
import ClaimDetails from "./pages/ClaimDetails";
import AgentDashboard from "./pages/AgentDashboard";
import AuditPage from "./pages/AuditPage";
import AuditClaim from "./pages/AuditClaim";
import KamaiDashboard from "./pages/KamaiDashboard";
import ProtectionDashboard from "./pages/ProtectionDashboard";
import ContinuityDashboard from "./pages/ContinuityDashboard";
import UnifiedKamaiDashboard from "./pages/UnifiedKamaiDashboard";
import PilotDashboard from "./pages/PilotDashboard";
import NetworkOpsDashboard from "./pages/NetworkOpsDashboard";
import SecurityCentre from "./pages/SecurityCentre";
import "./styles.css";

function ProtectedRoute({ children, roles }) {
  const { user } = useAuth();
  if (!localStorage.getItem("saathi_token") || !user) {
    return <Navigate to="/app/login" replace />;
  }
  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/app/dashboard" replace />;
  }
  return children;
}

function Router() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/app/login" element={<Login />} />

      <Route
        path="/app"
        element={
          <ProtectedRoute>
            <App />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route
          path="dashboard"
          element={
            user?.role === "AGENT" || user?.role === "ADMIN" ? (
              <AgentDashboard />
            ) : (
              <ConversationHome />
            )
          }
        />
        <Route path="claims" element={<Dashboard />} />
        <Route
          path="ops"
          element={
            <ProtectedRoute roles={["AGENT", "ADMIN"]}>
              <AgentDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="audit"
          element={
            <ProtectedRoute roles={["ADMIN"]}>
              <AuditPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="claims/:claimId/audit"
          element={
            <ProtectedRoute roles={["AGENT", "ADMIN"]}>
              <AuditClaim />
            </ProtectedRoute>
          }
        />
        <Route path="claims/new" element={<NewClaim />} />
        <Route path="claims/:id" element={<ClaimDetails />} />
        <Route path="kamai" element={<KamaiDashboard />} />
        <Route path="protection" element={<ProtectionDashboard />} />
        <Route path="continuity" element={<ContinuityDashboard />} />
        <Route path="kamai-hub" element={<UnifiedKamaiDashboard />} />
        <Route path="pilot" element={<PilotDashboard />} />
        <Route path="security" element={<SecurityCentre />} />
        <Route
          path="network"
          element={
            <ProtectedRoute roles={["AGENT", "ADMIN"]}>
              <NetworkOpsDashboard />
            </ProtectedRoute>
          }
        />
      </Route>

      <Route path="*" element={<Navigate to="/app/login" replace />} />
    </Routes>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <Router />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
