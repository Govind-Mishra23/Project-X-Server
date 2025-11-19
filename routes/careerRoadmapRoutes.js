import express from 'express';
import { 
    generateCareerRoadmap, 
    generateSkillDevelopmentPlan 
} from '../controllers/careerRoadmapController.js';
import { protectUser } from '../middleware/authMiddleware.js';

const router = express.Router();

console.log('Career Roadmap routes module loaded');

// Route to generate career roadmap (protected - requires user authentication)
router.post('/roadmap', protectUser, generateCareerRoadmap);

// Backward-compatible alias to support clients calling "/generate"
router.post('/generate', protectUser, generateCareerRoadmap);

// Route to generate skill development plan (protected - requires user authentication)
router.post('/skill-plan', protectUser, generateSkillDevelopmentPlan);

export default router;
