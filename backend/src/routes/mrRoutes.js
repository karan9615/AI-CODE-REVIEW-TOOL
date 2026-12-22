import express from "express";
import { validateToken } from "../middleware/authMiddleware.js";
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
router.post("/review-mr", validateToken, validateReview, handleValidation, requireModel, reviewMR);
router.post("/generate-content", validateToken, validateGenerateContent, handleValidation, requireModel, generateContent);

// Writes: send exactly what the user approved
router.post("/post-comments", validateToken, validateComments, handleValidation, postComments);
router.post("/update-content", validateToken, validateUpdateContent, handleValidation, updateMRContent);
router.post("/mr", validateToken, validateMRCreation, handleValidation, createMR);

export default router;
