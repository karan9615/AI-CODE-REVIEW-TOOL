import { body, param, validationResult } from "express-validator";

// IDs go into GitLab API paths, and AI_BLOCKED_PROJECTS compares them: only plain numbers
const NUMBER = { min: 1, allow_leading_zeroes: false };
const projectId = body("projectId").isInt(NUMBER).withMessage("Project ID must be a number");
const mrIid = body("mrIid").isInt(NUMBER).withMessage("MR IID must be a number");
const model = body("model").isString().notEmpty().withMessage("Model is required");
const projectContext = body("projectContext").optional().isString();

const title = (field) =>
  body(field)
    .isString()
    .trim()
    .isLength({ min: 1, max: 255 })
    .withMessage("Title must be 1 to 255 characters");

// Validation Rules
export const validateProjectId = [projectId];

/** IDs from the URL. They go into GitLab API paths, so only digits are allowed. */
export const validateIds = [
  param("projectId").isInt({ min: 1 }).withMessage("Invalid project ID"),
  param("mrIid").optional().isInt({ min: 1 }).withMessage("Invalid merge request number"),
];

export const validateReview = [
  projectId,
  mrIid,
  model,
  projectContext,
  body("since").optional().matches(/^[0-9a-f]{40,64}$/),
  body("pending").optional().isArray({ max: 1000 }),
  body(["pending.*.id", "pending.*.filePath", "pending.*.lineId", "pending.*.code"]).isString(),
  body("rejected").optional().isArray({ max: 200 }),
  body("rejected.*.key").isString().notEmpty(),
  body(["rejected.*.verdict", "rejected.*.category", "rejected.*.issue"]).optional().isString().isLength({ max: 300 }),
];

export const validateGenerateContent = [
  projectId,
  model,
  projectContext,
  body("mrIid").optional().isInt(NUMBER),
  body().custom((value) => {
    if (value.mrIid || (value.source_branch && value.target_branch)) return true;
    throw new Error("Give an MR IID, or a source and a target branch");
  }),
];

export const validateComments = [
  projectId,
  mrIid,
  body("comments").isArray({ min: 1, max: 100 }).withMessage("Choose 1 to 100 comments"),
  body("comments.*.id").isString().notEmpty(),
  body("comments.*.filePath").isString().notEmpty(),
  body("comments.*.comment").isString().trim().notEmpty().withMessage("A comment cannot be empty"),
  body(["comments.*.lineId", "comments.*.code", "comments.*.category"]).optional().isString(),
  body("comments.*.fix")
    .optional({ values: "null" })
    .custom((fix) => typeof fix.original === "string" && typeof fix.replacement === "string"),
];

export const validateUpdateContent = [projectId, mrIid, title("title"), body("description").isString()];

export const validateMRCreation = [
  projectId,
  body("mr").isObject().withMessage("MR object is required"),
  body("mr.source_branch").notEmpty().withMessage("Source branch is required"),
  body("mr.target_branch").notEmpty().withMessage("Target branch is required"),
  title("mr.title"),
  body("mr.description").optional().isString(),
];

// Reusable middleware to handle validation errors
export const handleValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: "Validation failed",
      details: errors.array().map((err) => `${err.path}: ${err.msg}`),
    });
  }
  next();
};
