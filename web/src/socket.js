import { io } from "socket.io-client";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:8000";

export function createSaathiSocket() {
  const token = localStorage.getItem("saathi_token");
  if (!token) return null;

  return io(SOCKET_URL, {
    auth: { token },
    transports: ["websocket", "polling"],
    reconnectionAttempts: 5
  });
}
