import express from 'express';
import { 
    generateInterviewQuestions, 
    generateInterviewFeedback, 
    generateMockInterview 
} from '../controllers/interviewPrepController.js';
import { protectUser } from '../middleware/authMiddleware.js';

const router = express.Router();

console.log('Interview Prep routes module loaded');

// Route to generate AI interview questions (protected - requires user authentication)
router.post('/questions', protectUser, generateInterviewQuestions);

// Route to generate AI interview feedback (protected - requires user authentication)
router.post('/feedback', protectUser, generateInterviewFeedback);

// Route to generate mock interview session (protected - requires user authentication)
router.post('/mock-interview', protectUser, generateMockInterview);

export default router;
