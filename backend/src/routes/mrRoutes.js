import express from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import {
  validateMRCreation,
  validateReview,
  validateComments,
  validateGenerateContent,
  validateUpdateContent,
  handleValidation,
} from "../middleware/validator.js";
import {
  createMR,
  reviewMR,
  postComments,
  generateContent,
  updateMRContent,
  requireModel,
} from "../controllers/mrController.js";

const router = express.Router();

// AI proposals: read from GitLab, write nothing
router.post("/review-mr", requireAuth, validateReview, handleValidation, requireModel, reviewMR);
router.post("/generate-content", requireAuth, validateGenerateContent, handleValidation, requireModel, generateContent);

// Writes: send exactly what the user approved
router.post("/post-comments", requireAuth, validateComments, handleValidation, postComments);
router.post("/update-content", requireAuth, validateUpdateContent, handleValidation, updateMRContent);
router.post("/mr", requireAuth, validateMRCreation, handleValidation, createMR);

export default router;
