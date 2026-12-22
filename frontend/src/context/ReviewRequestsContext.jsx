import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useModels } from "./ModelsContext";
import { useToast } from "./ToastContext";
import { api } from "../utils/api";
import { paths } from "../utils/paths";
import { permissionStatus } from "../utils/permission";
import { reviewTask, startReview } from "../utils/reviewTask";
import { keys, read } from "../utils/store";
import { getTask } from "../utils/tasks";
import { plural } from "../utils/text";

const ReviewRequestsContext = createContext();
const AUTO_KEY = "auto_review";
const CHECK_EVERY_MS = 2 * 60 * 1000;

const savedAuto = () => {
  try {
    return localStorage.getItem(AUTO_KEY) === "on";
  } catch {
    return false;
  }
};

/** Only one tab reviews at a time. Browsers without locks just run it. */
const inOneTab = (work) =>
  navigator.locks ? navigator.locks.request("auto-review", { ifAvailable: true }, (lock) => lock && work()) : work();

/**
 * MRs that have the user as a reviewer, and the automatic reviews of them.
 * Runs in the browser, so only while the app is open: the server does not keep
 * anyone's GitLab token.
 */
export function ReviewRequestsProvider({ children }) {
  const { chosen } = useModels();
  const toast = useToast();
  const navigate = useNavigate();
  const [requests, setRequests] = useState(null);
  const [error, setError] = useState(null);
  const [auto, setAutoState] = useState(savedAuto);

  const load = useCallback(async () => {
    try {
      setRequests(await api("/review-requests", {}, "GET"));
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    const timer = auto && setInterval(load, CHECK_EVERY_MS);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [load, auto]);

  const tell = useCallback(
    (mr, message, failed) => {
      if (document.hidden && window.Notification?.permission === "granted") {
        try {
          const notification = new Notification(message, { body: mr.title, tag: `review-${mr.id}` });
          notification.onclick = () => {
            window.focus();
            navigate(paths.review(mr.project.id, mr.iid));
            notification.close();
          };
          return;
        } catch {
          // Phones do not allow this: show it in the page instead
        }
      }
      if (failed) toast.error(message);
      else toast.success(message);
    },
    [toast, navigate],
  );

  // The loop below outlives a render, so it reads the current values from here
  const current = useRef({});
  current.current = { auto, chosen };
  const tried = useRef(new Set()); // MR versions that failed or were cancelled: not again by itself
  const busy = useRef(false);

  useEffect(() => {
    if (!auto || !chosen || !requests || busy.current) return;

    const isDue = (mr) =>
      !mr.draft &&
      !tried.current.has(`${mr.id}:${mr.sha}`) &&
      permissionStatus(mr.project, current.current.chosen) === "allowed" &&
      !read(keys.review(mr.project.id, mr.iid)) &&
      getTask(reviewTask(mr.project.id, mr.iid)).status === "idle";

    const reviewAll = async () => {
      for (const mr of requests) {
        if (!current.current.auto) return;
        if (!isDue(mr)) continue;
        tried.current.add(`${mr.id}:${mr.sha}`);
        const draft = await startReview(mr.project.id, mr, current.current.chosen.value);
        if (!current.current.auto) return; // Turned off or signed out meanwhile
        if (draft) {
          const count = draft.review.findings.length;
          tell(
            mr,
            `Reviewed !${mr.iid} in ${mr.project.name}: ${count > 0 ? plural(count, "finding") : "nothing found"}`,
          );
          continue;
        }
        const { status, error: reason } = getTask(reviewTask(mr.project.id, mr.iid));
        if (status !== "error") continue; // Cancelled by the user
        tell(mr, `Could not review !${mr.iid} in ${mr.project.name}. ${reason}`, true);
        return; // Probably the AI key or its limit: the next check tries the next one
      }
    };

    busy.current = true;
    inOneTab(reviewAll).finally(() => {
      busy.current = false;
    });
  }, [auto, chosen, requests, tell]);

  useEffect(
    () => () => {
      current.current = { auto: false };
    },
    [],
  );

  const setAuto = useCallback((on) => {
    setAutoState(on);
    try {
      localStorage.setItem(AUTO_KEY, on ? "on" : "off");
    } catch {
      // Storage is blocked: it stays on until the page closes
    }
    if (on && window.Notification?.permission === "default") Notification.requestPermission();
  }, []);

  const value = useMemo(
    () => ({ requests, error, reload: load, auto, setAuto }),
    [requests, error, load, auto, setAuto],
  );
  return <ReviewRequestsContext.Provider value={value}>{children}</ReviewRequestsContext.Provider>;
}

export const useReviewRequests = () => useContext(ReviewRequestsContext);
