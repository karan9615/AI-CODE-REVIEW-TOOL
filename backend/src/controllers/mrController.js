import { mrService } from "../services/mrService.js";
import { isValidModel, getValidModelKeys } from "../config/aiConfig.js";
import { errorMessage } from "../gitlab/gitlabService.js";

/**
 * MR Controller - HTTP Request Handler Layer
 *
 * Thin wrappers that read the request, call the service and format the answer.
 */

/** The user's own AI key from the secure session cookie, or an API header. */
const aiKey = (req) => req.session?.aiConfig?.apiKey || req.headers["x-ai-api-key"];

/** Run a handler and turn failures into a JSON error the app can show. */
const handle = (action, fn) => async (req, res) => {
  try {
    res.json(await fn(req));
  } catch (e) {
    const status = e.statusCode || (e.response?.status >= 400 && e.response.status < 500 ? e.response.status : 500);
    console.error(`${action} failed:`, e.response?.data || e.message);
    res.status(status).json({ error: errorMessage(e) });
  }
};

/** Reject unknown models before any work starts. */
export const requireModel = (req, res, next) => {
  if (isValidModel(req.body.model)) return next();
  return res.status(400).json({
    error: `Valid model is required. Available: ${getValidModelKeys().join(", ")}`,
  });
};

/**
 * POST /api/review-mr
 * Body: { projectId, mrIid, model, projectContext? }
 * Returns findings for the user to check. Writes nothing to GitLab.
 */
export const reviewMR = handle("MR review", (req) => {
  const { projectId, mrIid, model, projectContext } = req.body;
  return mrService.reviewMR(req.token, projectId, mrIid, model, aiKey(req), projectContext);
});

/**
 * POST /api/post-comments
 * Body: { projectId, mrIid, comments: [{ id, filePath, lineId, code, category, comment }] }
 */
export const postComments = handle("Posting comments", (req) => {
  const { projectId, mrIid, comments } = req.body;
  return mrService.postComments(req.token, projectId, mrIid, comments);
});

/**
 * POST /api/generate-content
 * Body: { projectId, model, projectContext?, mrIid } or
 *       { projectId, model, projectContext?, source_branch, target_branch }
 * Returns a proposed title and description. Writes nothing to GitLab.
 */
export const generateContent = handle("Content generation", (req) => {
  const { projectId, mrIid, source_branch, target_branch, model, projectContext } = req.body;
  return mrService.generateContent(
    req.token,
    projectId,
    { mrIid, source_branch, target_branch },
    model,
    aiKey(req),
    projectContext,
  );
});

/**
 * POST /api/update-content
 * Body: { projectId, mrIid, title, description }
 */
export const updateMRContent = handle("MR update", async (req) => {
  const { projectId, mrIid, title, description } = req.body;
  const mr = await mrService.updateMR(req.token, projectId, mrIid, { title, description });
  return { success: true, mr };
});

/**
 * POST /api/mr
 * Body: { projectId, mr: { source_branch, target_branch, title, description, ... } }
 */
export const createMR = handle("MR creation", async (req) => {
  const { projectId, mr } = req.body;
  const { source_branch, target_branch, title, description, assignee_id, reviewer_ids, remove_source_branch } = mr;
  const created = await mrService.createMR(req.token, projectId, {
    source_branch,
    target_branch,
    title,
    description,
    assignee_id,
    reviewer_ids,
    remove_source_branch,
  });
  return { success: true, mr: created };
});
