import express from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { validateProjectId, validateIds, handleValidation } from "../middleware/validator.js";
import {
  getProjects,
  getProject,
  getBranches,
  getMergeRequests,
  getMergeRequest,
  getProjectMembers,
  getReviewRequests,
} from "../controllers/gitlabController.js";

const router = express.Router();

router.get("/review-requests", requireAuth, getReviewRequests);
router.get("/projects", requireAuth, getProjects);
router.get("/projects/:projectId", requireAuth, validateIds, handleValidation, getProject);
router.get("/projects/:projectId/members", requireAuth, validateIds, handleValidation, getProjectMembers);
router.get("/projects/:projectId/merge-requests/:mrIid", requireAuth, validateIds, handleValidation, getMergeRequest);
router.post("/branches", requireAuth, validateProjectId, handleValidation, getBranches);
router.post("/mrs", requireAuth, validateProjectId, handleValidation, getMergeRequests);

export default router;
