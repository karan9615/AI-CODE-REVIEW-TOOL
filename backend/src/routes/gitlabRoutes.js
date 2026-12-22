import express from "express";
import { validateToken } from "../middleware/authMiddleware.js";
import { validateProjectId, validateIds, handleValidation } from "../middleware/validator.js";
import {
  getProjects,
  getProject,
  getBranches,
  getMergeRequests,
  getMergeRequest,
  getProjectMembers,
} from "../controllers/gitlabController.js";

const router = express.Router();

router.get("/projects", validateToken, getProjects);
router.get("/projects/:projectId", validateToken, validateIds, handleValidation, getProject);
router.get("/projects/:projectId/members", validateToken, validateIds, handleValidation, getProjectMembers);
router.get("/projects/:projectId/merge-requests/:mrIid", validateToken, validateIds, handleValidation, getMergeRequest);
router.post("/branches", validateToken, validateProjectId, handleValidation, getBranches);
router.post("/mrs", validateToken, validateProjectId, handleValidation, getMergeRequests);

export default router;
