import { useCallback, useEffect, useState } from "react";
import { AUTH_EXPIRED, api } from "../utils/api";
import { GITLAB_COM, SERVER_KEY, openServer } from "../utils/server";

/** status: "checking" | "offline" | "signedOut" | "signedIn" */
export const useAuth = () => {
  const [status, setStatus] = useState("checking");
  const [loading, setLoading] = useState(false); // Signing in
  const [error, setError] = useState(null);
  const [gitlabUrls, setGitlabUrls] = useState([]); // Servers the user can sign in to

  const check = useCallback(async () => {
    setStatus("checking");
    setError(null);
    try {
      const { authenticated, gitlabUrl, userId, gitlabUrls: urls } = await api("/auth/check", {}, "GET");
      // The backend is deployed separately: an older one only knows gitlab.com
      setGitlabUrls(urls || [GITLAB_COM]);
      if (authenticated) openServer(gitlabUrl || GITLAB_COM, userId);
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

  // Tabs share the session. When another tab signs in to a different server,
  // start over here, so that nothing on this screen is sent to the wrong one.
  useEffect(() => {
    const onStorage = ({ key }) => key === SERVER_KEY && check();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [check]);

  const login = useCallback(async (credentials) => {
    setLoading(true);
    setError(null);
    try {
      const { gitlabUrl, user } = await api("/auth/login", credentials);
      openServer(gitlabUrl || GITLAB_COM, user?.id);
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

  return { status, loading, error, gitlabUrls, check, login, logout };
};
