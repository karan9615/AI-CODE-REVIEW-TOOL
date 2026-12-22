import { mrService } from "../services/mrService.js";
import { getModelConfig } from "../config/aiConfig.js";
import { assertAiAllowed } from "../utils/aiAccess.js";
import { handle } from "../utils/handle.js";

/**
 * MR Controller - HTTP Request Handler Layer
 *
 * Thin wrappers that read the request, call the service and format the answer.
 */

/** The user's own AI key from the encrypted session, or an API header. */
const aiKey = (req) => req.aiConfig?.apiKey || req.headers["x-ai-api-key"];

/** Reject a model this user cannot use, before any work starts. */
export const requireModel = (req, res, next) => {
  const model = getModelConfig(req.body.model);
  const reject = (error) => res.status(400).json({ error });

  if (!model) return reject("Choose an AI model. The one you had is no longer available.");
  // A key must only ever go to the company it belongs to
  if (req.aiConfig && req.aiConfig.provider !== model.provider) {
    return reject("This model needs an API key of another AI company. Choose another model.");
  }
  // On the server's key, only the models its owner chose
  if (model.listed && !aiKey(req)) return reject("This model needs your own API key. Choose another model.");
  return next();
};

/**
 * POST /api/review-mr
 * Body: { projectId, mrIid, model, projectContext? }
 * Returns findings for the user to check. Writes nothing to GitLab.
 */
export const reviewMR = handle("MR review", async (req) => {
  const { projectId, mrIid, model, projectContext, rejected, since, pending } = req.body;
  await assertAiAllowed(req.gitlab, projectId);
  return mrService.reviewMR(req.gitlab, projectId, mrIid, model, aiKey(req), projectContext, {
    rejected,
    since,
    pending,
  });
});

/**
 * POST /api/post-comments
 * Body: { projectId, mrIid, comments: [{ id, filePath, lineId, code, category, comment, fix? }] }
 */
export const postComments = handle("Posting comments", (req) => {
  const { projectId, mrIid, comments } = req.body;
  return mrService.postComments(req.gitlab, projectId, mrIid, comments);
});

/**
 * POST /api/generate-content
 * Body: { projectId, model, projectContext?, mrIid } or
 *       { projectId, model, projectContext?, source_branch, target_branch }
 * Returns a proposed title and description. Writes nothing to GitLab.
 */
export const generateContent = handle("Content generation", async (req) => {
  const { projectId, mrIid, source_branch, target_branch, model, projectContext } = req.body;
  await assertAiAllowed(req.gitlab, projectId);
  return mrService.generateContent(
    req.gitlab,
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
  const mr = await mrService.updateMR(req.gitlab, projectId, mrIid, { title, description });
  return { success: true, mr };
});

/**
 * POST /api/mr
 * Body: { projectId, mr: { source_branch, target_branch, title, description, ... } }
 */
export const createMR = handle("MR creation", async (req) => {
  const { projectId, mr } = req.body;
  const { source_branch, target_branch, title, description, assignee_id, reviewer_ids, remove_source_branch } = mr;
  const created = await mrService.createMR(req.gitlab, projectId, {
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
