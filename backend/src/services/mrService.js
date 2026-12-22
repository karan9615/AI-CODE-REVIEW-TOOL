import * as gl from "../gitlab/gitlabService.js";
import {
  generateMRContent,
  generateInlineReviews,
  formatDescriptionToMarkdown,
} from "../review/reviewService.js";
import { toPosition } from "../review/lineMapper.js";
import { commentKey, withMarker, findMarkers } from "../review/commentMarker.js";
import jiraDiscovery from "./jiraDiscovery.js";
import { repoDiscovery } from "./repoDiscovery.js";
import logger from "../utils/logger.js";

/**
 * MR Service - Business Logic Layer
 *
 * This service handles the complex orchestration of creating merge requests
 * and performing AI-powered code reviews. It separates business logic from
 * HTTP request handling (controllers).
 *
 * Key Responsibilities:
 * - Orchestrate multi-step MR creation workflow
 * - Handle AI review generation and posting
 * - Manage error recovery (fallbacks for inline comments)
 * - Return structured results for controllers
 */
export const mrService = {
  /**
   * Create a new Merge Request with AI-generated content and review
   *
   * Workflow:
   * 1. Compare source and target branches to get diffs
   * 2. Use AI to generate MR title and description
   * 3. Create the MR on GitLab
   * 4. Wait for diff_refs (commit SHAs) to be ready
   * 5. Generate AI review comments for changed code
   * 6. Post inline comments (with fallback to general comments)
   *
   * @param {string} token - GitLab API token
   * @param {string|number} projectId - GitLab project ID
   * @param {string} model - AI model name (e.g., 'chatgpt', 'gemini')
   * @param {Object} branches - Branch configuration
   * @param {string} branches.source_branch - Source branch name
   * @param {string} branches.target_branch - Target branch name (usually 'main')
   * @returns {Promise<Object>} Result object with MR details and comment statistics
   */
  async createAndReviewMR(
    token,
    projectId,
    model,
    {
      source_branch,
      target_branch,
      assignee_id,
      reviewer_ids,
      remove_source_branch,
    },
    apiKey = null,
    projectContext = "",
  ) {
    logger.info(`Creating MR: ${source_branch} -> ${target_branch}`);

    // Step 1: Compare branches to get code changes
    const diffs = await gl.compareBranches(
      token,
      projectId,
      target_branch, // Base branch
      source_branch, // Branch with changes
    );

    if (!diffs || diffs.length === 0) {
      throw new Error("No differences found between branches");
    }

    logger.info(`Found ${diffs.length} file changes`);

    // Step 2: Discover Jira Context
    let jiraContext = "";
    let linkedTicket = null;
    try {
      const ticket = await jiraDiscovery.findTicket({
        title: source_branch, // Often branch has the ID
        source_branch,
        description: "", // New MR, no desc yet
      });
      if (ticket) {
        jiraContext = ticket.content;
        linkedTicket = { key: ticket.key };
      }
    } catch (err) {
      logger.warn(`Failed to discover Jira ticket: ${err.message}`);
    }

    // Step 3: Generate MR title and description using AI
    const { title, description } = await generateMRContent(
      model,
      diffs,
      apiKey,
      projectContext,
      jiraContext,
    );
    logger.info(`Generated MR title: ${title}`);

    // Step 3: Create the Merge Request
    const mrPayload = {
      source_branch,
      target_branch,
      title,
      description,
      assignee_id,
      reviewer_ids,
      remove_source_branch,
    };

    // Ensure description is a string and not empty (Format if it's an object or JSON string)
    mrPayload.description = formatDescriptionToMarkdown(description);
    
    const created = await gl.createMR(token, projectId, mrPayload);

    logger.info(`Created MR #${created.iid}`);

    // Step 4: Get diff_refs (commit SHAs needed for inline comments)
    // GitLab needs time to process the MR, so we retry if not ready
    const mrDetails = await gl.getMRDetails(token, projectId, created.iid);
    let diffRefs = mrDetails.diff_refs || null;

    if (!diffRefs?.base_sha || !diffRefs?.head_sha) {
      diffRefs = await gl.getDiffRefsWithRetry(token, projectId, created.iid);
    }

    // If still not ready, skip inline comments (MR is still created)
    if (!diffRefs?.base_sha || !diffRefs?.head_sha) {
      logger.warn(
        `diff_refs not available for MR #${created.iid}. Skipping inline comments.`,
      );
      return {
        success: true,
        iid: created.iid,
        web_url: created.web_url,
        comments: {
          status: "skipped",
          total: 0,
          posted: 0,
          failed: 0,
          skipped: true,
          reason: "diff_refs not ready yet",
        },
      };
    }

    const { base_sha, start_sha, head_sha } = diffRefs;

    // Step 5: Fetch detailed diffs for the MR
    // Retry fetching diffs until they actually contain diff content (GitLab async calculation)
    let mrDiffs = [];
    let diffRetries = 5;

    while (diffRetries > 0) {
      mrDiffs = await gl.getDiffs(token, projectId, created.iid);

      // Check if we have valid diff strings (at least one file has a diff)
      const hasContent = mrDiffs.some((d) => d.diff && d.diff.length > 0);

      if (hasContent || mrDiffs.length === 0) {
        break;
      }

      logger.warn(
        `Diff content empty for MR #${created.iid}, retrying... (${diffRetries})`,
      );
      await new Promise((r) => setTimeout(r, 1000));
      diffRetries--;
    }

    logger.info(`Fetched ${mrDiffs.length} diffs for inline review`);

    // Step 4.5: Fetch Global Repository Context (Configs, MD files, and Connected Files)
    let repoContext = { configs: {}, docs: [], connected: {} };
    try {
      logger.info(`🛰️ Starting Repo Discovery for project ${projectId}...`);
      const changedPaths = mrDiffs.map(d => d.new_path);
      repoContext = await repoDiscovery.getRepoContext(token, projectId, head_sha, changedPaths, mrDiffs);
      logger.info(`✅ Repo Context gathered successfully.`);
    } catch (err) {
      logger.warn(`Repo discovery failed: ${err.message}`);
    }

    // Step 6: Generate and post AI review comments
    const review = await generateInlineReviews(model, mrDiffs, [], apiKey, projectContext, jiraContext, repoContext);
    const result = await this._postReview(token, projectId, created.iid, review, {
      base_sha,
      start_sha,
      head_sha,
    });

    return {
      success: true,
      iid: created.iid,
      web_url: created.web_url,
      jiraTicket: linkedTicket,
      comments: result,
    };
  },

  async updateMRContent(token, projectId, mrIid, model, apiKey = null, projectContext = "") {
    logger.info(`Updating content for MR !${mrIid}`);

    // Get MR diffs
    // Note: getDiffs returns an array of diff objects
    const diffs = await gl.getDiffs(token, projectId, mrIid);

    if (!diffs || diffs.length === 0) {
      throw new Error("No changes found in this merge request");
    }

    // Discover Jira Context (Using the same robust logic as Review)
    let jiraContext = "";
    try {
      const mrDetails = await gl.getMRDetails(token, projectId, mrIid);
      const ticket = await jiraDiscovery.findTicket({
        title: mrDetails.title,
        source_branch: mrDetails.source_branch,
        description: mrDetails.description,
      });
      if (ticket) {
        jiraContext = ticket.content;
      }
    } catch (err) {
      logger.warn(`Jira discovery failed during update: ${err.message}`);
    }

    // Generate new content
    let { title, description } = await generateMRContent(
      model,
      diffs,
      apiKey,
      projectContext,
      jiraContext,
    );

    // Format description if it's an object or JSON string (common with Mistral)
    description = formatDescriptionToMarkdown(description);

    logger.info(`Generated new title: ${title}`);

    // Update MR
    const updated = await gl.updateMR(token, projectId, mrIid, {
      title,
      description,
    });

    return updated.data;
  },

  /**
   * Review an existing Merge Request with AI
   *
   * @param {string} token - GitLab API token
   * @param {string|number} projectId - GitLab project ID
   * @param {string|number} mrIid - Merge Request IID (internal ID)
   * @param {string} model - AI model name
   * @returns {Promise<Object>} Result object with comment statistics
   */
  async reviewExistingMR(token, projectId, mrIid, model, apiKey = null, projectContext = "") {
    logger.info(`Starting AI review for MR #${mrIid}`);

    // Step 1: Get MR details and validate state
    const mrDetails = await gl.getMRDetails(token, projectId, mrIid);

    if (mrDetails.state === "merged" || mrDetails.state === "closed") {
      throw new Error(`Cannot review ${mrDetails.state} merge request`);
    }

    // Step 2: Get diff_refs (may need retry)
    let diffRefs = mrDetails.diff_refs || null;

    if (!diffRefs?.base_sha || !diffRefs?.head_sha) {
      diffRefs = await gl.getDiffRefsWithRetry(token, projectId, mrIid);
    }

    if (!diffRefs?.base_sha || !diffRefs?.head_sha) {
      throw new Error(
        "MR diff_refs not ready yet. Please try again in a few seconds.",
      );
    }

    const { base_sha, start_sha, head_sha } = diffRefs;
    // Step 3: Fetch MR diffs
    const mrDiffs = await gl.getDiffs(token, projectId, mrIid);
    logger.info(`Fetched ${mrDiffs.length} diffs for MR #${mrIid}`);

    // Step 2.5: Fetch Global Repository Context (Configs, MD files, and Connected Files)
    let repoContext = { configs: {}, docs: [], connected: {} };
    try {
      logger.info(`🛰️ Starting Repo Discovery for project ${projectId}...`);
      const changedPaths = mrDiffs.map(d => d.new_path);
      repoContext = await repoDiscovery.getRepoContext(token, projectId, head_sha, changedPaths, mrDiffs);
      logger.info(`✅ Repo Context gathered successfully.`);
    } catch (err) {
      logger.warn(`Repo discovery failed: ${err.message}`);
    }

    if (!mrDiffs || mrDiffs.length === 0) {
      throw new Error("No diffs found for this merge request");
    }

    // Step 4: Fetch existing comments to prevent duplicates (Context for AI)
    let existingCommentsForAI = [];
    let existingKeys = new Set();
    try {
      const existingDiscussions = await gl.getMRDiscussions(
        token,
        projectId,
        mrIid,
      );

      existingKeys = findMarkers(
        existingDiscussions.flatMap((d) => d.notes.map((note) => note.body)),
      );

      existingDiscussions.forEach((discussion) => {
        discussion.notes.forEach((note) => {
          if (note.position && note.position.new_path && note.body) {
            const line = note.position.new_line || note.position.old_line;
            // Only include relevant fields to save token context
            existingCommentsForAI.push({
              filePath: note.position.new_path,
              line: line,
              preview: note.body.substring(0, 100).replace(/\n/g, " "), // Condensed preview
            });
          }
        });
      });
    } catch (err) {
      logger.warn(
        `Failed to fetch existing comments for context: ${err.message}`,
      );
    }

    // Step 4.5: Discover Jira Context (RAG)
    let jiraContext = "";
    let linkedTicket = null;
    try {
      const ticket = await jiraDiscovery.findTicket({
        title: mrDetails.title,
        source_branch: mrDetails.source_branch,
        description: mrDetails.description,
      });

      if (ticket) {
        jiraContext = ticket.content;
        linkedTicket = { key: ticket.key };
      }
    } catch (err) {
      logger.warn(`Jira discovery failed during existing MR review: ${err.message}`);
    }

    // Step 5: Generate AI reviews
    // The MR title and description are left alone here; "Enhance" updates them.
    const review = await generateInlineReviews(
      model,
      mrDiffs,
      existingCommentsForAI,
      apiKey,
      projectContext,
      jiraContext,
      repoContext,
    );

    if (review.totalChunks > 0 && review.failedChunks === review.totalChunks) {
      throw new Error(`AI review failed: ${review.lastError?.message || "unknown error"}`);
    }

    // Step 6: Post comments
    const result = await this._postReview(
      token,
      projectId,
      mrIid,
      review,
      { base_sha, start_sha, head_sha },
      existingKeys,
    );

    return {
      success: true,
      iid: mrIid,
      jiraTicket: linkedTicket,
      comments: result,
    };
  },

  /**
   * Post a review to the MR and describe honestly how it went (private helper)
   *
   * status is one of:
   * - "clean":   everything was reviewed and nothing was found
   * - "issues":  everything was reviewed and there are findings
   * - "partial": the AI could not review some of the diff
   * - "failed":  the AI could not review any of the diff
   * - "skipped": there was no text diff to review
   *
   * @private
   * @param {Object} review - Result of generateInlineReviews
   * @param {Object} shas - Commit SHAs (base_sha, start_sha, head_sha)
   * @param {Set<string>} existingKeys - Keys of AI comments already on the MR
   * @returns {Promise<Object>} {status, total, posted, failed, duplicates, ...}
   */
  async _postReview(token, projectId, mrIid, review, shas, existingKeys = new Set()) {
    const { failedChunks, totalChunks } = review;

    // Only our own earlier comments count as duplicates, never a human's
    const isNew = (comment) => !existingKeys.has(commentKey(comment));
    const comments = review.comments.filter(isNew);
    const unplaced = review.unplaced.filter(isNew);
    const found = review.comments.length + review.unplaced.length;
    const total = comments.length + unplaced.length;

    let status = found > 0 ? "issues" : "clean";
    if (totalChunks === 0) status = "skipped";
    else if (failedChunks === totalChunks) status = "failed";
    else if (failedChunks > 0) status = "partial";

    logger.info(`Review ${status}: ${total} new of ${found} findings, ${failedChunks}/${totalChunks} parts failed`);

    const inline = await this._postComments(token, projectId, mrIid, comments, shas);
    const summaryPosted = await this._postUnplaced(token, projectId, mrIid, unplaced);

    await this._postStatusNote(token, projectId, mrIid, status, review, existingKeys.size > 0);

    return {
      status,
      total,
      posted: inline.posted + (summaryPosted ? unplaced.length : 0),
      failed: inline.failed + (summaryPosted ? 0 : unplaced.length),
      duplicates: found - total,
      failedChunks,
      totalChunks,
      ...(status === "skipped" && { skipped: true, reason: "No text changes to review" }),
    };
  },

  /**
   * Post findings whose line could not be confirmed as one general comment,
   * instead of guessing a line for them.
   * @private
   */
  async _postUnplaced(token, projectId, mrIid, unplaced) {
    if (unplaced.length === 0) return true;

    const body = [
      "**AI Review: findings without a confirmed line**",
      ...unplaced.map((c) => withMarker(`**File:** \`${c.filePath}\`\n\n${c.comment}`, commentKey(c))),
    ].join("\n\n---\n\n");

    try {
      await gl.comment(token, projectId, mrIid, body);
      return true;
    } catch (err) {
      logger.error(`Failed to post unplaced findings: ${err.message}`);
      return false;
    }
  },

  /**
   * Tell reviewers on the MR when a review was clean, partial or failed.
   * @private
   */
  async _postStatusNote(token, projectId, mrIid, status, { failedChunks, totalChunks }, reviewedBefore) {
    const notes = {
      clean: reviewedBefore
        ? "✅ **AI Review Complete**: No new issues found. Earlier comments on this merge request still apply."
        : "✅ **AI Review Complete**: No major issues found.",
      partial: `⚠️ **AI Review Incomplete**: ${failedChunks} of ${totalChunks} parts of this diff could not be reviewed. Please run the review again.`,
      failed: "⚠️ **AI Review Failed**: This merge request has not been reviewed. Please run the review again.",
    };
    if (!notes[status]) return;

    try {
      await gl.comment(token, projectId, mrIid, notes[status]);
    } catch (err) {
      logger.warn(`Failed to post review status: ${err.message}`);
    }
  },

  /**
   * Post inline comments to GitLab MR (private helper method)
   *
   * Attempts to post each comment as an inline comment.
   * If inline comment fails (e.g., line number mismatch), falls back to general comment.
   *
   * @private
   * @param {string} token - GitLab API token
   * @param {string|number} projectId - Project ID
   * @param {string|number} mrIid - MR IID
   * @param {Array} comments - Array of comment objects from AI
   * @param {Object} shas - Commit SHAs (base_sha, start_sha, head_sha)
   * @returns {Promise<Object>} Statistics: {total, posted, failed}
   */
  async _postComments(token, projectId, mrIid, comments, shas) {
    let successCount = 0;
    let failCount = 0;

    // Post each comment individually (allows partial success)
    // Post comments in parallel to speed up the process
    const postPromises = comments.map(async (comment) => {
      const key = commentKey(comment);

      try {
        // Try posting as inline comment (attached to specific line)
        await gl.createInlineComment(token, projectId, mrIid, {
          body: withMarker(comment.comment, key),
          position: toPosition(comment.row, shas, comment.diff),
        });
        return true; // Success
      } catch (commentError) {
        logger.warn(
          `Failed to post inline comment on ${comment.filePath}: ${commentError.message}`,
        );

        try {
          // Fallback: Post as general MR comment
          await gl.comment(
            token,
            projectId,
            mrIid,
            withMarker(`**Review (${comment.filePath}):** ${comment.comment}`, key),
          );
          return true; // Success (fallback)
        } catch (fallbackError) {
          logger.error(
            `Failed to post fallback comment: ${fallbackError.message}`,
          );
          return false; // Failure
        }
      }
    });

    const results = await Promise.all(postPromises);
    successCount = results.filter((r) => r === true).length;
    failCount = results.filter((r) => r === false).length;

    logger.info(
      `Posted ${successCount}/${comments.length} comments successfully`,
    );

    return {
      total: comments.length,
      posted: successCount,
      failed: failCount,
    };
  },
};
