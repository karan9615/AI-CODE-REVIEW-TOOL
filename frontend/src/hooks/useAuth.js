import { useCallback, useEffect, useState } from "react";
import { api } from "../utils/api";

export const useAuth = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [checking, setChecking] = useState(true); // First session check
  const [loading, setLoading] = useState(false); // Signing in
  const [error, setError] = useState(null);

  useEffect(() => {
    api("/auth/check", {}, "GET")
      .then((data) => setIsAuthenticated(Boolean(data.authenticated)))
      .catch((err) => setError(err.message))
      .finally(() => setChecking(false));
  }, []);

  const login = useCallback(async (token, apiKey, provider) => {
    setLoading(true);
    setError(null);
    try {
      await api("/auth/login", { token, apiKey, provider });
      setIsAuthenticated(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", {});
    } catch (err) {
      console.error(err);
    }
    setIsAuthenticated(false);
  }, []);

  return { isAuthenticated, checking, loading, error, login, logout };
};
