import express from 'express';
import { analyzeResume, getJobSuggestions } from '../controllers/atsController.js';
import { protectUser } from '../middleware/authMiddleware.js';

const router = express.Router();

console.log('ATS routes module loaded');

// Route to analyze resume (protected - requires user authentication)
router.post('/analyze', protectUser, analyzeResume);

// Test route to check Gemini API connectivity (temporary)
router.get('/test-gemini', async (req, res) => {
    try {
        const { GoogleGenerativeAI } = await import('@google/generative-ai');
        const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        
        // Try different models in order of preference
        const modelsToTry = [
            "gemini-1.5-flash",
            "gemini-1.5-flash",
            "gemini-1.5-pro-latest"
        ];
        
        for (const modelName of modelsToTry) {
            try {
                console.log(`Testing model: ${modelName}`);
                const model = genAI.getGenerativeModel({ 
                    model: modelName,
                    generationConfig: {
                        temperature: 0.7,
                        topK: 40,
                        topP: 0.95,
                        maxOutputTokens: 1024,
                    }
                });
                
                const result = await model.generateContent("Say hello briefly");
                const response = await result.response;
                
                console.log(`✅ Model ${modelName} works!`);
                return res.json({ 
                    success: true, 
                    message: "Gemini API is working",
                    model: modelName,
                    response: response.text() 
                });
            } catch (modelError) {
                console.log(`❌ Model ${modelName} failed:`, modelError.message);
                continue; // Try next model
            }
        }
        
        throw new Error("All tested models failed");
        
    } catch (error) {
        console.error('Test route error:', error);
        res.json({ 
            success: false, 
            message: "Gemini API test failed", 
            error: error.message 
        });
    }
});

// Route to get job title suggestions based on skills (protected)
router.post('/job-suggestions', protectUser, getJobSuggestions);

export default router;