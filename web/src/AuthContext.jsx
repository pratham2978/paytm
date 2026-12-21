import { createContext, useContext, useState } from "react";
import api from "./api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("saathi_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  async function login(email, password) {
    const response = await api.post("/auth/login", { email, password });
    const { token, user: loggedInUser } = response.data;
    localStorage.setItem("saathi_token", token);
    localStorage.setItem("saathi_user", JSON.stringify(loggedInUser));
    setUser(loggedInUser);
    return loggedInUser;
  }

  function logout() {
    api.post("/auth/logout").catch(() => {});
    localStorage.removeItem("saathi_token");
    localStorage.removeItem("saathi_user");
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
