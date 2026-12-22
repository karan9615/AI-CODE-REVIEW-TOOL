import * as gl from "../gitlab/gitlabService.js";
import {
  generateMRContent,
  generateInlineReviews,
  formatDescriptionToMarkdown,
} from "../review/reviewService.js";
import { parseDiff, resolveAnchor, snippetAround, toPosition } from "../review/lineMapper.js";
import { changedSince, isNearEdit } from "../review/changedSince.js";
import { isPrivateFile, withoutPrivateFiles } from "../review/privacy.js";
import { commentKey, withMarker, findMarkers } from "../review/commentMarker.js";
import { resolveFix, toPlainFix, toSuggestion } from "../review/suggestedFix.js";
import jiraDiscovery from "./jiraDiscovery.js";
import { repoDiscovery } from "./repoDiscovery.js";
import logger from "../utils/logger.js";
import { AppError } from "../utils/errors.js";

const EMPTY_REPO_CONTEXT = { configs: {}, docs: [], connected: {} };

/**
 * MR Service - Business Logic Layer
 *
 * AI output is never written to GitLab on its own. The AI methods
 * (`reviewMR`, `generateContent`) only read and return a proposal, and the
 * write methods (`createMR`, `updateMR`, `postComments`) only send what the
 * user approved in the app.
 */
export const mrService = {
  /**
   * Review an open MR with AI and return the findings. Writes nothing.
   *
   * status is one of:
   * - "clean":   everything was reviewed and nothing new was found
   * - "issues":  everything was reviewed and there are findings
   * - "partial": the AI could not review some of the diff
   * - "skipped": there was no text diff to review
   * - "unchanged": nothing in the diff changed since the earlier review
   *
   * @param {Object} options
   * @param {Array} options.rejected - [{key, verdict, category, issue}], newest
   *   first: findings the user rejected earlier. They are left out and counted
   * @param {string} options.since - Head commit of an earlier review. Only what
   *   changed after it is reviewed
   * @param {Array} options.pending - [{id, filePath, lineId, code, fix?}]:
   *   findings of that review the user has not decided on yet
   * @returns {Promise<Object>} {iid, status, scope, headSha, findings, stillOpen, duplicates, rejected, ...}
   *   where scope is "changes" or "all", headSha is the commit to pass as
   *   `since` next time (null when parts were not reviewed), and stillOpen has
   *   the pending findings whose line still exists, with their current place.
   *   withheld has the paths of changed files that are never sent to the AI
   */
  async reviewMR(auth, projectId, mrIid, model, apiKey = null, projectContext = "", options = {}) {
    const { rejected = [], since = null, pending = [] } = options;
    logger.info(`Starting AI review for MR !${mrIid}`);

    const loaded = await this._loadOpenMR(auth, projectId, mrIid);
    const { mr, shas } = loaded;
    const { diffs: allDiffs, withheld } = withoutPrivateFiles(loaded.diffs);
    if (loaded.diffs.length === 0) throw new AppError("This merge request has no changes to review.", 422);

    const changes = since ? await this._changedSince(auth, projectId, since, shas.head_sha, allDiffs) : null;
    const diffs = changes || allDiffs;

    const [repoContext, existing, ticket] = await Promise.all([
      diffs.length > 0 ? this._repoContext(auth, projectId, shas.head_sha, diffs) : EMPTY_REPO_CONTEXT,
      this._existingComments(auth, projectId, mrIid),
      this._jiraTicket(mr),
    ]);

    const review = await generateInlineReviews(
      model,
      diffs,
      existing.forPrompt,
      apiKey,
      projectContext,
      ticket?.content || "",
      repoContext,
      rejected,
    );
    const { failedChunks, totalChunks, lastError } = review;

    if (totalChunks > 0 && failedChunks === totalChunks) {
      throw new Error(`AI review failed: ${lastError?.message || "unknown error"}`);
    }

    // Only our own earlier comments count as duplicates, never a human's
    const all = [...review.comments, ...review.unplaced];
    const fresh = all.filter((comment) => !existing.keys.has(commentKey(comment)));
    const rejectedKeys = new Set(rejected.map(({ key }) => key));
    const shown = fresh.filter((comment) => !rejectedKeys.has(commentKey(comment)));
    const findings = shown.map((comment, index) => toFinding(comment, index));

    let status = findings.length > 0 ? "issues" : "clean";
    if (changes?.length === 0) status = "unchanged";
    else if (totalChunks === 0) status = "skipped";
    else if (failedChunks > 0) status = "partial";

    logger.info(`Review ${status}: ${findings.length} findings, ${failedChunks}/${totalChunks} parts failed`);

    return {
      iid: mr.iid,
      status,
      scope: changes ? "changes" : "all",
      headSha: failedChunks === 0 ? shas.head_sha : (changes && since) || null,
      findings,
      withheld,
      stillOpen: findStillOpen(pending, allDiffs, changes || []),
      duplicates: all.length - fresh.length,
      rejected: fresh.length - shown.length,
      earlierComments: existing.keys.size,
      failedChunks,
      totalChunks,
      jiraTicket: ticket ? { key: ticket.key } : null,
    };
  },

  /**
   * Post the comments the user chose. Lines are resolved again against the
   * current diff, so a push after the review cannot shift a comment onto
   * unrelated code.
   *
   * @param {Array} comments - [{id, filePath, lineId, code, category, comment, fix?}]
   * @returns {Promise<Object>} {results: [{id, result, fix?, error?}]} where result
   *   is "inline", "general" (no line), "duplicate" or "failed", and fix is
   *   "suggestion" (can be applied in GitLab) or "text" (the code has changed)
   */
  async postComments(auth, projectId, mrIid, comments) {
    const { shas, diffs } = await this._loadOpenMR(auth, projectId, mrIid);
    const files = diffs.map((diff) => ({ diff, rows: parseDiff(diff.diff) }));

    const discussions = await gl.getMRDiscussions(auth, projectId, mrIid);
    const existingKeys = findMarkers(noteBodies(discussions));

    const results = await Promise.all(
      comments.map(async (comment) => {
        const key = commentKey(comment);
        if (existingKeys.has(key)) return { id: comment.id, result: "duplicate" };

        const file = files.find(({ diff }) => diff.new_path === comment.filePath);
        const row = file ? resolveAnchor(file.rows, comment) : null;
        const withPlainFix = comment.fix ? `${comment.comment}\n\n${toPlainFix(comment.fix)}` : comment.comment;

        if (row) {
          const fix = resolveFix(file.rows, row, comment.fix);
          const body = fix ? `${comment.comment}\n\n${toSuggestion(fix)}` : withPlainFix;
          try {
            await gl.createInlineComment(auth, projectId, mrIid, {
              body: withMarker(body, key),
              position: toPosition(row, shas, file.diff),
            });
            return { id: comment.id, result: "inline", ...(comment.fix && { fix: fix ? "suggestion" : "text" }) };
          } catch (err) {
            logger.warn(`Inline comment on ${comment.filePath} rejected: ${err.message}`);
          }
        }

        try {
          const body = `**File:** \`${comment.filePath}\`\n\n${withPlainFix}`;
          await gl.comment(auth, projectId, mrIid, withMarker(body, key));
          return { id: comment.id, result: "general", ...(comment.fix && { fix: "text" }) };
        } catch (err) {
          logger.error(`Failed to post comment on ${comment.filePath}: ${err.message}`);
          return { id: comment.id, result: "failed", error: gl.errorMessage(err) };
        }
      }),
    );

    return { results };
  },

  /**
   * Propose a title and description. Writes nothing.
   *
   * @param {Object} source - {mrIid} for an existing MR, or
   *   {source_branch, target_branch} for one that does not exist yet
   * @returns {Promise<Object>} {title, description, current, jiraTicket}
   */
  async generateContent(auth, projectId, source, model, apiKey = null, projectContext = "") {
    let diffs;
    let current = null;
    let mr = { title: source.source_branch, source_branch: source.source_branch, description: "" };

    if (source.mrIid) {
      [mr, diffs] = await Promise.all([
        gl.getMRDetails(auth, projectId, source.mrIid),
        gl.getDiffs(auth, projectId, source.mrIid),
      ]);
      current = { title: mr.title, description: mr.description || "" };
    } else {
      diffs = await gl.compareBranches(auth, projectId, source.target_branch, source.source_branch);
    }

    if (!diffs || diffs.length === 0) {
      throw new AppError(
        source.mrIid
          ? "This merge request has no changes."
          : `${source.source_branch} has no changes that are not already in ${source.target_branch}.`,
        422,
      );
    }

    const allowed = withoutPrivateFiles(diffs).diffs;
    if (allowed.length === 0) {
      throw new AppError("Only files that are never sent to the AI have changed, such as .env. Write the text yourself.", 422);
    }

    const ticket = await this._jiraTicket(mr);
    const { title, description } = await generateMRContent(
      model,
      allowed,
      apiKey,
      projectContext,
      ticket?.content || "",
    );

    return {
      title,
      description: formatDescriptionToMarkdown(description),
      current,
      jiraTicket: ticket ? { key: ticket.key } : null,
    };
  },

  /** Create an MR with the title and description the user approved. */
  async createMR(auth, projectId, payload) {
    return gl.createMR(auth, projectId, payload);
  },

  /** Save the title and description the user approved. */
  async updateMR(auth, projectId, mrIid, { title, description }) {
    return (await gl.updateMR(auth, projectId, mrIid, { title, description })).data;
  },

  /**
   * Load an open MR with its SHAs and diffs. GitLab computes both in the
   * background, so a new MR may need a few retries.
   * @private
   */
  async _loadOpenMR(auth, projectId, mrIid) {
    const mr = await gl.getMRDetails(auth, projectId, mrIid);

    if (mr.state === "merged" || mr.state === "closed") {
      throw new AppError(`This merge request is already ${mr.state}.`, 409);
    }

    let shas = mr.diff_refs;
    if (!shas?.base_sha || !shas?.head_sha) {
      shas = await gl.getDiffRefsWithRetry(auth, projectId, mrIid);
    }
    if (!shas) {
      throw new AppError("GitLab is still preparing this merge request. Try again in a few seconds.", 503);
    }

    let diffs = [];
    for (let attempt = 0; attempt < 5; attempt++) {
      diffs = (await gl.getDiffs(auth, projectId, mrIid)) || [];
      if (diffs.length === 0 || diffs.some((d) => d.diff || d.renamed_file)) break;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    return { mr, shas, diffs };
  },

  /**
   * The parts of the MR that changed since an earlier commit, or null when
   * GitLab cannot tell, for example because a force push removed the commit.
   * @private
   */
  async _changedSince(auth, projectId, since, head, diffs) {
    try {
      return changedSince(diffs, await gl.compareCommits(auth, projectId, since, head));
    } catch (err) {
      logger.warn(`Cannot compare with the earlier review, reviewing everything: ${err.message}`);
      return null;
    }
  },

  /** @private */
  async _repoContext(auth, projectId, ref, diffs) {
    try {
      const paths = diffs.map((d) => d.new_path);
      return await repoDiscovery.getRepoContext(auth, projectId, ref, paths, diffs);
    } catch (err) {
      logger.warn(`Repo discovery failed: ${err.message}`);
      return EMPTY_REPO_CONTEXT;
    }
  },

  /** @private */
  async _existingComments(auth, projectId, mrIid) {
    try {
      const discussions = await gl.getMRDiscussions(auth, projectId, mrIid);
      const forPrompt = discussions
        .flatMap((d) => d.notes)
        .filter((note) => note.position?.new_path && note.body && !isPrivateFile(note.position.new_path))
        .map((note) => ({
          filePath: note.position.new_path,
          line: note.position.new_line || note.position.old_line,
          preview: note.body.substring(0, 100).replace(/\n/g, " "),
        }));
      return { keys: findMarkers(noteBodies(discussions)), forPrompt };
    } catch (err) {
      logger.warn(`Failed to fetch existing comments: ${err.message}`);
      return { keys: new Set(), forPrompt: [] };
    }
  },

  /** @private */
  async _jiraTicket({ title, source_branch, description }) {
    try {
      return await jiraDiscovery.findTicket({ title, source_branch, description });
    } catch (err) {
      logger.warn(`Jira discovery failed: ${err.message}`);
      return null;
    }
  },
};

const noteBodies = (discussions) => discussions.flatMap((d) => d.notes.map((note) => note.body));

const SEVERITIES = ["critical", "high", "medium"];

/**
 * Find undecided findings of an earlier review in the current diff. One whose
 * line is gone is left out. `nearChange` means code around it was changed, so
 * the problem may be solved.
 */
function findStillOpen(pending, diffs, changes) {
  const current = new Map(diffs.map((diff) => [diff.new_path, parseDiff(diff.diff)]));
  const changed = new Map(changes.map((diff) => [diff.new_path, diff]));

  return pending.flatMap(({ id, filePath, lineId, code, fix }) => {
    const rows = current.get(filePath);
    const row = rows && resolveAnchor(rows, { lineId, code });
    if (!row) return [];
    const nearChange = isNearEdit(changed.get(filePath), row);
    return { id, lineId: row.id, snippet: snippetAround(rows, row), fix: forApp(resolveFix(rows, row, fix)), nearChange };
  });
}

/** The part of a resolved fix that the app shows. */
const forApp = (fix) =>
  fix && { original: fix.original, replacement: fix.replacement, startLine: fix.startLine };

/** Shape one AI comment for the app, with the code around it. */
function toFinding(comment, index) {
  const severity = String(comment.severity || "").toLowerCase();
  return {
    id: `${commentKey(comment)}-${index}`,
    filePath: comment.filePath || "Unknown file",
    lineId: comment.row?.id || comment.lineId || "",
    code: comment.code || "",
    category: comment.category || "",
    severity: SEVERITIES.includes(severity) ? severity : "medium",
    comment: comment.comment,
    confirmed: Boolean(comment.row),
    snippet: comment.row ? snippetAround(comment.rows, comment.row) : [],
    fix: forApp(comment.fix ?? null),
  };
}
