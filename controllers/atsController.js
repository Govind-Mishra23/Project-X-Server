import { GoogleGenerativeAI } from '@google/generative-ai';

// Initialize Google Gemini AI
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const MODEL_OPTIONS = [
    'gemini-2.5-flash'
];

const BASE_GENERATION_CONFIG = {
    temperature: 0.7,
    topK: 40,
    topP: 0.95,
    maxOutputTokens: 4096
};

const isRecoverableModelError = (error) => {
    if (!error) return false;

    const message = `${error.message || ''}`.toLowerCase();
    return message.includes('was not found') ||
        message.includes('does not have access') ||
        message.includes('404') ||
        message.includes('permission_denied');
};

const generateContentWithFallback = async (prompt, { generationConfig = {} } = {}) => {
    const attempts = [];

    for (const modelName of MODEL_OPTIONS) {
        try {
            console.log(`Trying model: ${modelName}`);
            console.log(`Prompt length: ${prompt.length} characters`);
            
            const model = genAI.getGenerativeModel({
                model: modelName,
                generationConfig: {
                    ...BASE_GENERATION_CONFIG,
                    ...generationConfig
                }
            });

            const result = await model.generateContent(prompt);
            const response = await result.response;

            if (!response) {
                throw new Error(`No response returned from model ${modelName}`);
            }

            const text = response.text();
            if (!text || text.trim().length === 0) {
                throw new Error(`Empty response returned from model ${modelName}`);
            }

            return {
                text: text,
                model: modelName
            };
        } catch (error) {
            attempts.push({ model: modelName, message: error?.message });
            console.warn(`Model ${modelName} failed.`, error?.message || error);

            if (isRecoverableModelError(error)) {
                continue;
            }

            throw error;
        }
    }

    const fallbackError = new Error('No available Gemini model responded successfully');
    fallbackError.attempts = attempts;
    throw fallbackError;
};

// Analyze resume for ATS score
export const analyzeResume = async (req, res) => {
    console.log('=== ATS Analysis Started ===');
    console.log('Request body:', req.body);
    console.log('User:', req.user?._id);
    console.log('API Key present:', !!process.env.GEMINI_API_KEY);
    
    try {
        const { resumeText, jobTitle } = req.body;

        if (!resumeText || !jobTitle) {
            return res.json({ 
                success: false, 
                message: 'Resume text and job title are required' 
            });
        }

        // Validate API key
        if (!process.env.GEMINI_API_KEY) {
            console.error('GEMINI_API_KEY is not set');
            return res.json({ 
                success: false, 
                message: 'AI service configuration error' 
            });
        }

        const prompt = `You are an ATS (Applicant Tracking System) analyzer. Analyze the following resume for the ${jobTitle} position.

Resume Content:
${resumeText}

Job Title: ${jobTitle}

Please provide a detailed analysis in the following format:

SCORE: [Provide a number between 0-100 representing how well this resume matches the job]

KEYWORDS:
MATCHING: [List 3-5 relevant skills/keywords found in the resume]
MISSING: [List 3-5 important skills/keywords missing for this role]
MATCH: [Percentage of keyword match]

SUGGESTIONS:
1. [First suggestion to improve ATS score] (Potential increase: 5-15%)
2. [Second suggestion to improve ATS score] (Potential increase: 5-15%)
3. [Third suggestion to improve ATS score] (Potential increase: 5-15%)

JOBS:
1. [Alternative job title] | [Experience level] | [Match percentage]
2. [Alternative job title] | [Experience level] | [Match percentage]
3. [Alternative job title] | [Experience level] | [Match percentage]

Provide specific, actionable advice based on the resume content.`;

        let analysisText;
        let modelUsed;
        try {
            const { text, model } = await generateContentWithFallback(prompt);
            analysisText = text;
            modelUsed = model;
            console.log(`ATS analysis generated using model: ${modelUsed}`);
            console.log('Raw AI response:', analysisText);
        } catch (generationError) {
            console.error('AI generation failed for ATS analysis:', generationError);
            return res.json({
                success: false,
                message: 'AI model processing failed. Please try again later.'
            });
        }

        // Parse the analysis response
        const sections = analysisText.split('\n\n').filter(Boolean);
        console.log('Parsed sections:', sections.length);
        
        // Find score from any section, not just the first one
        let score = 0;
        const scoreSection = sections.find(s => s.includes('SCORE:')) || '';
        console.log('Score section found:', !!scoreSection, scoreSection.substring(0, 100));
        
        // Try multiple patterns for score extraction
        let scoreMatch = scoreSection.match(/SCORE:\s*(\d+)/);
        if (!scoreMatch) {
            // Try alternative patterns
            scoreMatch = analysisText.match(/(?:score|rating|match):\s*(\d+)/i);
        }
        if (!scoreMatch) {
            // Try finding any percentage or score in the text
            scoreMatch = analysisText.match(/(\d{1,2})%/);
        }
        if (!scoreMatch) {
            // Try finding standalone numbers that could be scores (0-100)
            const numbers = analysisText.match(/\b([0-9]{1,2}|100)\b/g);
            if (numbers) {
                // Take the first reasonable score (0-100)
                const potentialScore = numbers.find(n => parseInt(n) <= 100);
                if (potentialScore) scoreMatch = [null, potentialScore];
            }
        }
        
        score = scoreMatch ? parseInt(scoreMatch[1]) : 0;
        console.log('Extracted score:', score);

        let keywordAnalysis = null;
        const keywordSection = sections.find(s => s.startsWith('KEYWORDS:'));
        if (keywordSection) {
            const lines = keywordSection.split('\n');
            const matching = lines
                .find(l => l.startsWith('MATCHING:'))
                ?.replace('MATCHING:', '')
                .split(',')
                .map(s => s.trim())
                .filter(Boolean) || [];
            const missing = lines
                .find(l => l.startsWith('MISSING:'))
                ?.replace('MISSING:', '')
                .split(',')
                .map(s => s.trim())
                .filter(Boolean) || [];
            const matchPercent = parseInt(
                lines.find(l => l.startsWith('MATCH:'))?.match(/\d+/) || '0'
            );

            keywordAnalysis = { matching, missing, matchPercent };
        }

        let suggestions = [];
        const suggestionSection = sections.find(s => s.startsWith('SUGGESTIONS:'));
        if (suggestionSection) {
            const suggestionLines = suggestionSection
                .split('\n')
                .slice(1)
                .filter(Boolean);
            suggestions = suggestionLines.map(line => {
                const [suggestion, increase] = line
                    .split('(Potential increase:')
                    .map(s => s.trim());
                return {
                    text: suggestion.replace(/^\d+\.\s*/, ''),
                    increase: parseInt(increase?.match(/\d+/) || '0')
                };
            });
        }

        let jobRecommendations = [];
        const jobSection = sections.find(s => s.startsWith('JOBS:'));
        if (jobSection) {
            const jobLines = jobSection.split('\n').slice(1).filter(Boolean);
            jobRecommendations = jobLines.map(line => {
                const parts = line
                    .replace(/^\d+\.\s*/, '')
                    .split('|')
                    .map(s => s.trim());
                return {
                    title: parts[0] || '',
                    experience: parts[1] || '',
                    match: parseInt(parts[2] || '0')
                };
            });
        }

        console.log('ATS Analysis completed for job title:', jobTitle);

        res.json({
            success: true,
            data: {
                score,
                keywordAnalysis,
                suggestions,
                jobRecommendations,
                rawAnalysis: analysisText
            }
        });

    } catch (error) {
        console.error('=== ATS Analysis Error ===');
        console.error('Error details:', {
            name: error.name,
            message: error.message,
            stack: error.stack?.substring(0, 500)
        });
        res.json({ 
            success: false, 
            message: 'Failed to analyze resume. Please try again.' 
        });
    }
};

// Get job title suggestions based on skills
export const getJobSuggestions = async (req, res) => {
    try {
        const { skills } = req.body;

        if (!skills || skills.length === 0) {
            return res.json({ 
                success: false, 
                message: 'Skills are required for job suggestions' 
            });
        }

        // Validate API key
        if (!process.env.GEMINI_API_KEY) {
            return res.json({ 
                success: false, 
                message: 'AI service configuration error' 
            });
        }

        const prompt = `Based on these skills: ${skills.join(', ')}

Suggest 5 most relevant job titles that match these skills.
Format as a simple list:
1. [Job Title]
2. [Job Title]
3. [Job Title]
4. [Job Title]
5. [Job Title]

Focus on commonly used job titles in the industry.`;

        let suggestionsText;
        try {
            const { text, model } = await generateContentWithFallback(prompt, {
                generationConfig: {
                    temperature: 0.6,
                    maxOutputTokens: 512
                }
            });
            suggestionsText = text;
            console.log(`Job suggestions generated using model: ${model}`);
        } catch (generationError) {
            console.error('AI generation failed for job suggestions:', generationError);
            return res.json({
                success: false,
                message: 'AI model processing failed. Please try again later.'
            });
        }

        // Parse job title suggestions
        const jobTitles = suggestionsText
            .split('\n')
            .filter(line => line.match(/^\d+\./))
            .map(line => line.replace(/^\d+\.\s*/, '').trim())
            .filter(Boolean);

        res.json({
            success: true,
            jobTitles
        });

    } catch (error) {
        console.error('Error getting job suggestions:', error);
        res.json({ 
            success: false, 
            message: 'Failed to get job suggestions. Please try again.' 
        });
    }
};