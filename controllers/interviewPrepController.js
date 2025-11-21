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

// Generate AI Interview Questions
export const generateInterviewQuestions = async (req, res) => {
    console.log('=== AI Interview Questions Generation Started ===');
    console.log('Request body:', req.body);
    console.log('User:', req.user?._id);
    
    try {
        const { jobTitle, experienceLevel, questionType, resumeText } = req.body;

        if (!jobTitle || !experienceLevel || !questionType) {
            return res.json({ 
                success: false, 
                message: 'Job title, experience level, and question type are required' 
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

        const prompt = `You are an expert interview coach. Generate ${questionType} interview questions for a ${experienceLevel} ${jobTitle} position.

${resumeText ? `Resume Context:\n${resumeText}\n` : ''}

Please provide questions in the following format:

BEHAVIORAL_QUESTIONS:
1. [Question 1] (Difficulty: Easy/Medium/Hard)
2. [Question 2] (Difficulty: Easy/Medium/Hard)
3. [Question 3] (Difficulty: Easy/Medium/Hard)

TECHNICAL_QUESTIONS:
1. [Question 1] (Difficulty: Easy/Medium/Hard)
2. [Question 2] (Difficulty: Easy/Medium/Hard)
3. [Question 3] (Difficulty: Easy/Medium/Hard)

SITUATIONAL_QUESTIONS:
1. [Question 1] (Difficulty: Easy/Medium/Hard)
2. [Question 2] (Difficulty: Easy/Medium/Hard)
3. [Question 3] (Difficulty: Easy/Medium/Hard)

TIPS:
- [Tip 1 for this role]
- [Tip 2 for this role]
- [Tip 3 for this role]

Focus on questions that are relevant to the ${jobTitle} role and ${experienceLevel} level. Make them practical and realistic.`;

        let questionsText;
        let modelUsed;
        try {
            const { text, model } = await generateContentWithFallback(prompt);
            questionsText = text;
            modelUsed = model;
            console.log(`Interview questions generated using model: ${modelUsed}`);
        } catch (generationError) {
            console.error('AI generation failed for interview questions:', generationError);
            return res.json({
                success: false,
                message: 'AI model processing failed. Please try again later.'
            });
        }

        // Parse the questions response
        const sections = questionsText.split('\n\n').filter(Boolean);
        
        let behavioralQuestions = [];
        let technicalQuestions = [];
        let situationalQuestions = [];
        let tips = [];

        // Parse behavioral questions
        const behavioralSection = sections.find(s => s.startsWith('BEHAVIORAL_QUESTIONS:'));
        if (behavioralSection) {
            behavioralQuestions = behavioralSection
                .split('\n')
                .slice(1)
                .filter(line => line.match(/^\d+\./))
                .map(line => {
                    const match = line.match(/^\d+\.\s*(.+?)\s*\(Difficulty:\s*(.+?)\)/);
                    return {
                        question: match ? match[1].trim() : line.replace(/^\d+\.\s*/, '').trim(),
                        difficulty: match ? match[2].trim() : 'Medium'
                    };
                });
        }

        // Parse technical questions
        const technicalSection = sections.find(s => s.startsWith('TECHNICAL_QUESTIONS:'));
        if (technicalSection) {
            technicalQuestions = technicalSection
                .split('\n')
                .slice(1)
                .filter(line => line.match(/^\d+\./))
                .map(line => {
                    const match = line.match(/^\d+\.\s*(.+?)\s*\(Difficulty:\s*(.+?)\)/);
                    return {
                        question: match ? match[1].trim() : line.replace(/^\d+\.\s*/, '').trim(),
                        difficulty: match ? match[2].trim() : 'Medium'
                    };
                });
        }

        // Parse situational questions
        const situationalSection = sections.find(s => s.startsWith('SITUATIONAL_QUESTIONS:'));
        if (situationalSection) {
            situationalQuestions = situationalSection
                .split('\n')
                .slice(1)
                .filter(line => line.match(/^\d+\./))
                .map(line => {
                    const match = line.match(/^\d+\.\s*(.+?)\s*\(Difficulty:\s*(.+?)\)/);
                    return {
                        question: match ? match[1].trim() : line.replace(/^\d+\.\s*/, '').trim(),
                        difficulty: match ? match[2].trim() : 'Medium'
                    };
                });
        }

        // Parse tips
        const tipsSection = sections.find(s => s.startsWith('TIPS:'));
        if (tipsSection) {
            tips = tipsSection
                .split('\n')
                .slice(1)
                .filter(line => line.trim().startsWith('-'))
                .map(line => line.replace(/^-\s*/, '').trim())
                .filter(Boolean);
        }

        console.log('Interview questions generation completed for job title:', jobTitle);

        res.json({
            success: true,
            data: {
                jobTitle,
                experienceLevel,
                questionType,
                behavioralQuestions,
                technicalQuestions,
                situationalQuestions,
                tips,
                rawQuestions: questionsText
            }
        });

    } catch (error) {
        console.error('=== Interview Questions Generation Error ===');
        console.error('Error details:', {
            name: error.name,
            message: error.message,
            stack: error.stack?.substring(0, 500)
        });
        res.json({ 
            success: false, 
            message: 'Failed to generate interview questions. Please try again.' 
        });
    }
};

// Generate AI Interview Feedback
export const generateInterviewFeedback = async (req, res) => {
    console.log('=== AI Interview Feedback Generation Started ===');
    console.log('Request body:', req.body);
    console.log('User:', req.user?._id);
    
    try {
        const { question, answer, jobTitle, questionType } = req.body;

        if (!question || !answer || !jobTitle) {
            return res.json({ 
                success: false, 
                message: 'Question, answer, and job title are required' 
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

        const prompt = `You are an expert interview coach. Analyze this interview response and provide detailed feedback.

Job Title: ${jobTitle}
Question Type: ${questionType || 'General'}
Question: ${question}
Answer: ${answer}

Please provide feedback in the following format:

SCORE: [Rate from 1-10]

STRENGTHS:
- [Strength 1]
- [Strength 2]
- [Strength 3]

IMPROVEMENTS:
- [Improvement 1]
- [Improvement 2]
- [Improvement 3]

SUGGESTED_ANSWER:
[Provide a better answer example]

TIPS:
- [Tip 1 for this type of question]
- [Tip 2 for this type of question]

Be constructive and specific. Focus on actionable advice.`;

        let feedbackText;
        let modelUsed;
        try {
            const { text, model } = await generateContentWithFallback(prompt);
            feedbackText = text;
            modelUsed = model;
            console.log(`Interview feedback generated using model: ${modelUsed}`);
        } catch (generationError) {
            console.error('AI generation failed for interview feedback:', generationError);
            return res.json({
                success: false,
                message: 'AI model processing failed. Please try again later.'
            });
        }

        // Parse the feedback response
        const sections = feedbackText.split('\n\n').filter(Boolean);
        
        let score = 5;
        let strengths = [];
        let improvements = [];
        let suggestedAnswer = '';
        let tips = [];

        // Parse score
        const scoreSection = sections.find(s => s.includes('SCORE:'));
        if (scoreSection) {
            const scoreMatch = scoreSection.match(/SCORE:\s*(\d+)/);
            if (scoreMatch) {
                score = parseInt(scoreMatch[1]);
            }
        }

        // Parse strengths
        const strengthsSection = sections.find(s => s.startsWith('STRENGTHS:'));
        if (strengthsSection) {
            strengths = strengthsSection
                .split('\n')
                .slice(1)
                .filter(line => line.trim().startsWith('-'))
                .map(line => line.replace(/^-\s*/, '').trim())
                .filter(Boolean);
        }

        // Parse improvements
        const improvementsSection = sections.find(s => s.startsWith('IMPROVEMENTS:'));
        if (improvementsSection) {
            improvements = improvementsSection
                .split('\n')
                .slice(1)
                .filter(line => line.trim().startsWith('-'))
                .map(line => line.replace(/^-\s*/, '').trim())
                .filter(Boolean);
        }

        // Parse suggested answer
        const suggestedSection = sections.find(s => s.startsWith('SUGGESTED_ANSWER:'));
        if (suggestedSection) {
            suggestedAnswer = suggestedSection
                .replace('SUGGESTED_ANSWER:', '')
                .trim();
        }

        // Parse tips
        const tipsSection = sections.find(s => s.startsWith('TIPS:'));
        if (tipsSection) {
            tips = tipsSection
                .split('\n')
                .slice(1)
                .filter(line => line.trim().startsWith('-'))
                .map(line => line.replace(/^-\s*/, '').trim())
                .filter(Boolean);
        }

        console.log('Interview feedback generation completed for job title:', jobTitle);

        res.json({
            success: true,
            data: {
                question,
                answer,
                jobTitle,
                questionType,
                score,
                strengths,
                improvements,
                suggestedAnswer,
                tips,
                rawFeedback: feedbackText
            }
        });

    } catch (error) {
        console.error('=== Interview Feedback Generation Error ===');
        console.error('Error details:', {
            name: error.name,
            message: error.message,
            stack: error.stack?.substring(0, 500)
        });
        res.json({ 
            success: false, 
            message: 'Failed to generate interview feedback. Please try again.' 
        });
    }
};

// Generate Mock Interview Session
export const generateMockInterview = async (req, res) => {
    console.log('=== Mock Interview Generation Started ===');
    console.log('Request body:', req.body);
    console.log('User:', req.user?._id);
    
    try {
        const { jobTitle, experienceLevel, duration, resumeText } = req.body;

        if (!jobTitle || !experienceLevel || !duration) {
            return res.json({ 
                success: false, 
                message: 'Job title, experience level, and duration are required' 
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

        const prompt = `You are an expert interview coach. Create a comprehensive mock interview session for a ${experienceLevel} ${jobTitle} position.

${resumeText ? `Resume Context:\n${resumeText}\n` : ''}

Duration: ${duration} minutes

Please provide a complete mock interview in the following format:

INTERVIEW_OVERVIEW:
- Duration: ${duration} minutes
- Format: [Interview format]
- Focus Areas: [Key areas to focus on]

QUESTIONS:
1. [Opening question] (Type: Ice Breaker, Time: 2-3 min)
2. [Behavioral question] (Type: Behavioral, Time: 5-7 min)
3. [Technical question] (Type: Technical, Time: 8-10 min)
4. [Situational question] (Type: Situational, Time: 5-7 min)
5. [Closing question] (Type: Closing, Time: 2-3 min)

EVALUATION_CRITERIA:
- Communication Skills: [What to look for]
- Technical Knowledge: [What to assess]
- Problem Solving: [How to evaluate]
- Cultural Fit: [What to consider]

PREPARATION_TIPS:
- [Tip 1]
- [Tip 2]
- [Tip 3]

Create a realistic interview flow that matches the ${duration}-minute duration.`;

        let interviewText;
        let modelUsed;
        try {
            const { text, model } = await generateContentWithFallback(prompt);
            interviewText = text;
            modelUsed = model;
            console.log(`Mock interview generated using model: ${modelUsed}`);
        } catch (generationError) {
            console.error('AI generation failed for mock interview:', generationError);
            return res.json({
                success: false,
                message: 'AI model processing failed. Please try again later.'
            });
        }

        // Parse the mock interview response
        const sections = interviewText.split('\n\n').filter(Boolean);
        
        let overview = {
            duration: `${duration} minutes`,
            format: 'Standard Interview',
            focusAreas: 'General'
        };
        let questions = [];
        let evaluationCriteria = {
            communication: '',
            technical: '',
            problemSolving: '',
            culturalFit: ''
        };
        let preparationTips = [];

        // Parse overview
        const overviewSection = sections.find(s => s.startsWith('INTERVIEW_OVERVIEW:'));
        if (overviewSection) {
            const lines = overviewSection.split('\n').slice(1);
            const durationLine = lines.find(l => l.includes('Duration:'));
            const formatLine = lines.find(l => l.includes('Format:'));
            const focusLine = lines.find(l => l.includes('Focus Areas:'));
            
            if (durationLine) overview.duration = durationLine.replace(/.*Duration:\s*[-]?\s*/i, '').trim();
            if (formatLine) overview.format = formatLine.replace(/.*Format:\s*[-]?\s*/i, '').trim();
            if (focusLine) overview.focusAreas = focusLine.replace(/.*Focus Areas:\s*[-]?\s*/i, '').trim();
        }

        // Parse questions
        const questionsSection = sections.find(s => s.startsWith('QUESTIONS:'));
        if (questionsSection) {
            const lines = questionsSection.split('\n').slice(1).filter(line => line.trim());
            
            lines.forEach(line => {
                // Try to match the full format
                const fullMatch = line.match(/^\d+\.\s*(.+?)\s*\(Type:\s*(.+?),\s*Time:\s*(.+?)\)/i);
                if (fullMatch) {
                    questions.push({
                        question: fullMatch[1].trim(),
                        type: fullMatch[2].trim(),
                        time: fullMatch[3].trim()
                    });
                    return;
                }
                
                // Try to match partial format with just type
                const typeMatch = line.match(/^\d+\.\s*(.+?)\s*\(Type:\s*(.+?)\)/i);
                if (typeMatch) {
                    questions.push({
                        question: typeMatch[1].trim(),
                        type: typeMatch[2].trim(),
                        time: '5 min'
                    });
                    return;
                }
                
                // Try to match just the numbered question
                const simpleMatch = line.match(/^\d+\.\s*(.+)/);
                if (simpleMatch) {
                    questions.push({
                        question: simpleMatch[1].trim(),
                        type: 'General',
                        time: '5 min'
                    });
                }
            });
        }

        // Parse evaluation criteria
        const criteriaSection = sections.find(s => s.startsWith('EVALUATION_CRITERIA:'));
        if (criteriaSection) {
            const lines = criteriaSection.split('\n').slice(1);
            const commLine = lines.find(l => l.match(/Communication Skills:/i));
            const techLine = lines.find(l => l.match(/Technical Knowledge:/i));
            const probLine = lines.find(l => l.match(/Problem Solving:/i));
            const cultLine = lines.find(l => l.match(/Cultural Fit:/i));
            
            if (commLine) evaluationCriteria.communication = commLine.replace(/.*Communication Skills:\s*[-]?\s*/i, '').trim();
            if (techLine) evaluationCriteria.technical = techLine.replace(/.*Technical Knowledge:\s*[-]?\s*/i, '').trim();
            if (probLine) evaluationCriteria.problemSolving = probLine.replace(/.*Problem Solving:\s*[-]?\s*/i, '').trim();
            if (cultLine) evaluationCriteria.culturalFit = cultLine.replace(/.*Cultural Fit:\s*[-]?\s*/i, '').trim();
        }

        // Parse preparation tips
        const tipsSection = sections.find(s => s.startsWith('PREPARATION_TIPS:'));
        if (tipsSection) {
            preparationTips = tipsSection
                .split('\n')
                .slice(1)
                .filter(line => line.trim().startsWith('-'))
                .map(line => line.replace(/^-\s*/, '').trim())
                .filter(Boolean);
        }

        console.log('Mock interview generation completed for job title:', jobTitle);
        console.log('Parsed questions count:', questions.length);
        console.log('Parsed tips count:', preparationTips.length);

        res.json({
            success: true,
            data: {
                jobTitle,
                experienceLevel,
                duration,
                overview,
                questions,
                evaluationCriteria,
                preparationTips,
                rawInterview: interviewText
            }
        });

    } catch (error) {
        console.error('=== Mock Interview Generation Error ===');
        console.error('Error details:', {
            name: error.name,
            message: error.message,
            stack: error.stack?.substring(0, 500)
        });
        res.json({ 
            success: false, 
            message: 'Failed to generate mock interview. Please try again.' 
        });
    }
};
