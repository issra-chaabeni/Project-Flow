import { useCallback, useEffect, useState } from "react";
import { AuthContext } from "./auth-store";
import { api, setAccessToken, setUnauthorizedHandler } from "../lib/api";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(async (email, password) => {
    const result = await api("/auth/login", { method: "POST", body: { email, password } });
    setAccessToken(result.token);
    setUser(result.user);
  }, []);

  const register = useCallback(async (full_name, email, password) => {
    const result = await api("/auth/register", {
      method: "POST",
      body: { full_name, email, password },
    });
    setAccessToken(result.token);
    setUser(result.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      // Clear the in-memory session even when the API cannot be reached.
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}