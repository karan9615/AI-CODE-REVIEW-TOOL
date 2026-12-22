import { GITLAB_COM, currentServer } from "./server";

/**
 * What the user decided about each finding, newest first. It keeps rejected
 * findings from coming back, and shows how often the AI is right.
 *
 * An entry is { key, mrIid, verdict, model, at, filePath, category, issue }.
 * verdict is "posted", "minor" (true but not worth raising) or "wrong".
 */
const MAX_ENTRIES = 1000;
const MAX_REJECTED = 200; // The most the API accepts

export const VERDICTS = { posted: "Posted", minor: "Not important", wrong: "Wrong" };

const storageKey = (projectId) => {
  const server = currentServer();
  return `ai_feedback_${server === GITLAB_COM ? "" : `${server}_`}${projectId}`;
};

/** Finding IDs are the key of the issue plus its position in the review. */
export const keyOf = (finding) => finding.id.replace(/-\d+$/, "");

const issueOf = (comment) =>
  comment
    .replace(/```[\s\S]*?(```|$)/g, "")
    .replace(/^\s*\*\*Issue:\*\*\s*/, "")
    .split(/\n{2,}|\*\*Risk:|\*\*Fix:/)[0]
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);

export function readFeedback(projectId) {
  try {
    const entries = JSON.parse(localStorage.getItem(storageKey(projectId)));
    return Array.isArray(entries) ? entries : [];
  } catch {
    return [];
  }
}

/** Returns false when the browser does not allow storage. */
function save(projectId, entries) {
  try {
    localStorage.setItem(storageKey(projectId), JSON.stringify(entries.slice(0, MAX_ENTRIES)));
    return true;
  } catch {
    return false;
  }
}

const isSame = (a, b) => a.key === b.key && a.mrIid === b.mrIid;

/** Store the verdict on some findings of one MR, replacing earlier verdicts on them. */
export function recordVerdict(projectId, mrIid, findings, verdict) {
  const added = findings.map((finding) => ({
    key: keyOf(finding),
    mrIid,
    verdict,
    model: finding.model || null,
    at: new Date().toISOString(),
    filePath: finding.filePath,
    category: finding.category,
    issue: issueOf(finding.comment),
  }));
  const others = readFeedback(projectId).filter((entry) => !added.some((a) => isSame(a, entry)));
  return save(projectId, [...added, ...others]);
}

export const undoVerdict = (projectId, mrIid, finding) =>
  save(
    projectId,
    readFeedback(projectId).filter((entry) => !isSame(entry, { key: keyOf(finding), mrIid })),
  );

/** Let the AI raise this again, on every MR. The other verdicts stay. */
export const forgetRejection = (projectId, key) =>
  save(
    projectId,
    readFeedback(projectId).filter((entry) => entry.key !== key || entry.verdict === "posted"),
  );

/** One entry per rejected issue, newest first. */
export function rejectedFindings(projectId) {
  const seen = new Set();
  return readFeedback(projectId).filter(
    ({ key, verdict }) => verdict !== "posted" && !seen.has(key) && Boolean(seen.add(key)),
  );
}

/** The part of the rejected findings that the review API needs. */
export const rejectedForReview = (projectId) =>
  rejectedFindings(projectId)
    .slice(0, MAX_REJECTED)
    .map(({ key, verdict, category, issue }) => ({ key, verdict, category, issue }));

/** Count verdicts per model, the most used model first. */
export function countByModel(entries) {
  const models = new Map();
  for (const { model, verdict } of entries) {
    if (!models.has(model)) models.set(model, { model, total: 0, posted: 0, minor: 0, wrong: 0 });
    const row = models.get(model);
    row.total++;
    row[verdict]++;
  }
  return [...models.values()].sort((a, b) => b.total - a.total);
}
