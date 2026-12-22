import { useCallback, useEffect, useState } from "react";
import { AUTH_EXPIRED, api } from "../utils/api";

/** status: "checking" | "offline" | "signedOut" | "signedIn" */
export const useAuth = () => {
  const [status, setStatus] = useState("checking");
  const [loading, setLoading] = useState(false); // Signing in
  const [error, setError] = useState(null);

  const check = useCallback(async () => {
    setStatus("checking");
    setError(null);
    try {
      const { authenticated } = await api("/auth/check", {}, "GET");
      setStatus(authenticated ? "signedIn" : "signedOut");
    } catch (err) {
      // Not the same as signed out: asking for the token again would not help
      setError(err.message);
      setStatus("offline");
    }
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  // Any request can find out that the token has expired. The URL stays, so
  // signing in again returns to the same screen.
  useEffect(() => {
    const onExpired = ({ detail }) => {
      setError(detail);
      setStatus("signedOut");
    };
    window.addEventListener(AUTH_EXPIRED, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED, onExpired);
  }, []);

  const login = useCallback(async (token, apiKey, provider) => {
    setLoading(true);
    setError(null);
    try {
      await api("/auth/login", { token, apiKey, provider });
      setStatus("signedIn");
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
  }, []);

  return { status, loading, error, check, login, logout };
};
