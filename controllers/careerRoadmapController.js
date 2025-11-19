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

// Helper function to determine optimal number of steps based on timeline and complexity
const calculateOptimalSteps = (timeline, currentRole, targetRole, experienceLevel) => {
    const timelineMonths = parseTimelineToMonths(timeline);
    const roleComplexity = calculateRoleComplexity(currentRole, targetRole, experienceLevel);
    
    // Base steps on timeline and complexity
    if (timelineMonths <= 3) return Math.max(3, roleComplexity);
    if (timelineMonths <= 6) return Math.max(4, roleComplexity + 1);
    if (timelineMonths <= 12) return Math.max(5, roleComplexity + 2);
    return Math.max(6, roleComplexity + 3);
};

const parseTimelineToMonths = (timeline) => {
    if (!timeline) return 12;
    const months = timeline.toLowerCase().match(/(\d+)\s*(month|year)/);
    if (months) {
        const value = parseInt(months[1]);
        return months[2].startsWith('year') ? value * 12 : value;
    }
    return 12;
};

const calculateRoleComplexity = (currentRole, targetRole, experienceLevel) => {
    let complexity = 3; // Base complexity
    
    // Increase complexity for senior roles
    if (targetRole.toLowerCase().includes('senior') || targetRole.toLowerCase().includes('lead')) complexity++;
    if (targetRole.toLowerCase().includes('manager') || targetRole.toLowerCase().includes('director')) complexity += 2;
    
    // Adjust for experience level
    if (experienceLevel === 'Entry Level') complexity++;
    if (experienceLevel === 'Senior Level') complexity--;
    
    return Math.max(3, Math.min(8, complexity)); // Keep between 3-8 steps
};

const generateStepStructure = (stepCount, timelineMonths) => {
    const steps = [];
    const monthsPerStep = Math.ceil(timelineMonths / stepCount);
    
    for (let i = 1; i <= stepCount; i++) {
        const startMonth = (i - 1) * monthsPerStep;
        const endMonth = Math.min(i * monthsPerStep, timelineMonths);
        steps.push({
            stepNumber: i,
            timeRange: `${startMonth}-${endMonth} months`,
            isConnectedTo: i < stepCount ? i + 1 : null
        });
    }
    return steps;
};

// Generate Career Roadmap
export const generateCareerRoadmap = async (req, res) => {
    console.log('=== Career Roadmap Generation Started ===');
    console.log('Request body:', req.body);
    console.log('User:', req.user?._id);
    
    try {
        const { currentRole, targetRole, experienceLevel, skills, goals, timeline, company } = req.body;

        if (!currentRole || !targetRole) {
            return res.json({ 
                success: false, 
                message: 'Current role and target role are required' 
            });
        }

        // Set default experience level if not provided
        const defaultExperienceLevel = experienceLevel || 'Mid Level';
        const timelineMonths = parseTimelineToMonths(timeline);
        const optimalSteps = calculateOptimalSteps(timeline, currentRole, targetRole, defaultExperienceLevel);
        const stepStructure = generateStepStructure(optimalSteps, timelineMonths);

        // Validate API key
        if (!process.env.GEMINI_API_KEY) {
            console.error('GEMINI_API_KEY is not set');
            return res.json({ 
                success: false, 
                message: 'AI service configuration error' 
            });
        }

        const stepsPrompt = stepStructure.map(step => 
            `STEP_${step.stepNumber} (${step.timeRange}):
- Title: [Concise step title - max 5 words]
- Summary: [Brief 1-sentence description]
- Key Skills: [2-3 essential skills]
- Priority Actions: [2-3 specific actions]
- Success Metrics: [How to measure progress]
- Next Step Connection: ${step.isConnectedTo ? `Leads to Step ${step.isConnectedTo}` : 'Final milestone'}`
        ).join('\n\n');

        const prompt = `Create a streamlined career roadmap for ${currentRole} → ${targetRole} transition.

Context:
- Current: ${currentRole} (${defaultExperienceLevel})
- Target: ${targetRole} at ${company || 'target company'}
- Timeline: ${timelineMonths} months
- Skills: ${skills?.slice(0, 5).join(', ') || 'To be developed'}
- Goals: ${goals || 'Career advancement'}

Format (keep responses concise and actionable):

OVERVIEW:
- Timeline: ${timelineMonths} months
- Complexity: [Low/Medium/High]
- Success Rate: [Percentage based on market conditions]

CAREER_PATH:
${stepsPrompt}

KEY_RESOURCES:
- Essential Skills: [Top 3 skills to develop]
- Quick Wins: [2-3 immediate actions]
- Network Targets: [Key people/groups to connect with]

Provide clear, actionable guidance without lengthy explanations. Focus on practical steps and measurable outcomes.`;

        let roadmapText;
        let modelUsed;
        try {
            const { text, model } = await generateContentWithFallback(prompt);
            roadmapText = text;
            modelUsed = model;
            console.log(`Career roadmap generated using model: ${modelUsed}`);
        } catch (generationError) {
            console.error('AI generation failed for career roadmap:', generationError);
            return res.json({
                success: false,
                message: 'AI model processing failed. Please try again later.'
            });
        }

        // Parse the roadmap response with dynamic step handling
        const sections = roadmapText.split('\n\n').filter(Boolean);
        
        let overview = {};
        let steps = [];
        let resources = {};

        // Parse overview
        const overviewSection = sections.find(s => s.startsWith('OVERVIEW:'));
        if (overviewSection) {
            const lines = overviewSection.split('\n').slice(1);
            overview = {
                currentPosition: currentRole,
                targetPosition: targetRole,
                targetCompany: company || 'Target company',
                experienceLevel: defaultExperienceLevel,
                timeline: lines.find(l => l.includes('Timeline:'))?.replace(/.*Timeline:\s*/, '').trim() || `${timelineMonths} months`,
                complexity: lines.find(l => l.includes('Complexity:'))?.replace(/.*Complexity:\s*/, '').trim() || 'Medium',
                successRate: lines.find(l => l.includes('Success Rate:'))?.replace(/.*Success Rate:\s*/, '').trim() || '75%',
                totalSteps: optimalSteps
            };
        }

        // Parse career path steps dynamically
        for (let stepNum = 1; stepNum <= optimalSteps; stepNum++) {
            const stepSection = sections.find(s => s.startsWith(`STEP_${stepNum} (`));
            if (stepSection) {
                const lines = stepSection.split('\n');
                const stepData = {
                    id: stepNum,
                    title: lines.find(l => l.includes('Title:'))?.replace(/.*Title:\s*/, '').trim() || `Step ${stepNum}`,
                    summary: lines.find(l => l.includes('Summary:'))?.replace(/.*Summary:\s*/, '').trim() || '',
                    keySkills: lines.find(l => l.includes('Key Skills:'))?.replace(/.*Key Skills:\s*/, '').trim().split(',').map(s => s.trim()).filter(Boolean) || [],
                    priorityActions: lines.find(l => l.includes('Priority Actions:'))?.replace(/.*Priority Actions:\s*/, '').trim().split(',').map(s => s.trim()).filter(Boolean) || [],
                    successMetrics: lines.find(l => l.includes('Success Metrics:'))?.replace(/.*Success Metrics:\s*/, '').trim() || '',
                    timeRange: stepStructure[stepNum - 1]?.timeRange || `${(stepNum - 1) * 3}-${stepNum * 3} months`,
                    isConnectedTo: stepNum < optimalSteps ? stepNum + 1 : null,
                    connectionType: stepNum < optimalSteps ? 'sequential' : 'final',
                    progress: 0,
                    status: 'pending'
                };
                steps.push(stepData);
            }
        }

        // Parse resources with cleaner structure
        const resourcesSection = sections.find(s => s.startsWith('KEY_RESOURCES:'));
        if (resourcesSection) {
            const lines = resourcesSection.split('\n').slice(1);
            resources = {
                essentialSkills: lines.find(l => l.includes('Essential Skills:'))?.replace(/.*Essential Skills:\s*/, '').trim().split(',').map(s => s.trim()).filter(Boolean) || [],
                quickWins: lines.find(l => l.includes('Quick Wins:'))?.replace(/.*Quick Wins:\s*/, '').trim().split(',').map(s => s.trim()).filter(Boolean) || [],
                networkTargets: lines.find(l => l.includes('Network Targets:'))?.replace(/.*Network Targets:\s*/, '').trim().split(',').map(s => s.trim()).filter(Boolean) || []
            };
        }

        // Generate node connections for visualization
        const nodeConnections = steps.map(step => ({
            from: step.id,
            to: step.isConnectedTo,
            type: step.connectionType,
            weight: step.keySkills?.length || 1
        })).filter(connection => connection.to !== null);

        console.log(`Career roadmap generated with ${optimalSteps} dynamic steps for transition: ${currentRole} -> ${targetRole}`);

        res.json({
            success: true,
            data: {
                overview,
                steps,
                resources,
                nodeConnections,
                metadata: {
                    totalSteps: optimalSteps,
                    timelineMonths,
                    generatedAt: new Date().toISOString(),
                    modelUsed
                }
            },
            // Legacy support - can be removed later
            steps: steps,
            overview: overview,
            resources: resources,
            rawRoadmap: roadmapText
        });

    } catch (error) {
        console.error('=== Career Roadmap Generation Error ===');
        console.error('Error details:', {
            name: error.name,
            message: error.message,
            stack: error.stack?.substring(0, 500)
        });
        res.json({ 
            success: false, 
            message: 'Failed to generate career roadmap. Please try again.' 
        });
    }
};

// Generate Skill Development Plan
export const generateSkillDevelopmentPlan = async (req, res) => {
    console.log('=== Skill Development Plan Generation Started ===');
    console.log('Request body:', req.body);
    console.log('User:', req.user?._id);
    
    try {
        const { skill, currentLevel, targetLevel, timeline, learningStyle } = req.body;

        if (!skill || !currentLevel || !targetLevel) {
            return res.json({ 
                success: false, 
                message: 'Skill, current level, and target level are required' 
            });
        }

        // Calculate dynamic learning phases
        const timelineMonths = parseTimelineToMonths(timeline) || 3;
        const learningPhases = calculateLearningPhases(currentLevel, targetLevel, timelineMonths);

        // Validate API key
        if (!process.env.GEMINI_API_KEY) {
            console.error('GEMINI_API_KEY is not set');
            return res.json({ 
                success: false, 
                message: 'AI service configuration error' 
            });
        }

        const phasesPrompt = learningPhases.map((phase, index) => 
            `PHASE_${index + 1} (${phase.timeRange}):
- Focus: [Main learning objective]
- Core Topics: [2-3 key concepts]
- Practice: [Hands-on exercises]
- Milestone: [Measurable outcome]`
        ).join('\n\n');

        const prompt = `Create a focused skill development plan for ${skill}.

Context:
- Skill: ${skill}
- Current: ${currentLevel} → Target: ${targetLevel}
- Timeline: ${timelineMonths} months
- Style: ${learningStyle || 'Mixed approach'}

Format (concise and practical):

SKILL_OVERVIEW:
- Learning Path: ${currentLevel} → ${targetLevel}
- Timeline: ${timelineMonths} months
- Difficulty: [Easy/Medium/Hard]
- Success Probability: [Percentage]

LEARNING_PHASES:
${phasesPrompt}

RESOURCES:
- Essential Free: [Top 3 free resources]
- Premium Options: [2 best paid resources]
- Practice Platforms: [Where to apply skills]

PROGRESS_TRACKING:
- Weekly Goals: [Specific weekly targets]
- Assessment Methods: [How to measure progress]
- Success Indicators: [Signs you're on track]

Keep responses actionable and avoid lengthy explanations.`;

        let planText;
        let modelUsed;
        try {
            const { text, model } = await generateContentWithFallback(prompt);
            planText = text;
            modelUsed = model;
            console.log(`Skill development plan generated using model: ${modelUsed}`);
        } catch (generationError) {
            console.error('AI generation failed for skill development plan:', generationError);
            return res.json({
                success: false,
                message: 'AI model processing failed. Please try again later.'
            });
        }

        // Parse the plan response with enhanced structure
        const sections = planText.split('\n\n').filter(Boolean);
        
        let overview = {};
        let phases = [];
        let resources = { essential: [], premium: [], practice: [] };
        let progressTracking = {};

        // Parse overview
        const overviewSection = sections.find(s => s.startsWith('SKILL_OVERVIEW:'));
        if (overviewSection) {
            const lines = overviewSection.split('\n').slice(1);
            overview = {
                skill,
                currentLevel,
                targetLevel,
                learningPath: lines.find(l => l.includes('Learning Path:'))?.replace(/.*Learning Path:\s*/, '').trim() || `${currentLevel} → ${targetLevel}`,
                timeline: lines.find(l => l.includes('Timeline:'))?.replace(/.*Timeline:\s*/, '').trim() || `${timelineMonths} months`,
                difficulty: lines.find(l => l.includes('Difficulty:'))?.replace(/.*Difficulty:\s*/, '').trim() || 'Medium',
                successProbability: lines.find(l => l.includes('Success Probability:'))?.replace(/.*Success Probability:\s*/, '').trim() || '80%',
                totalPhases: learningPhases.length
            };
        }

        // Parse learning phases dynamically
        learningPhases.forEach((phase, index) => {
            const phaseNum = index + 1;
            const phaseSection = sections.find(s => s.startsWith(`PHASE_${phaseNum} (`));
            if (phaseSection) {
                const lines = phaseSection.split('\n');
                const phaseData = {
                    id: phaseNum,
                    focus: lines.find(l => l.includes('Focus:'))?.replace(/.*Focus:\s*/, '').trim() || `Phase ${phaseNum}`,
                    coreTopics: lines.find(l => l.includes('Core Topics:'))?.replace(/.*Core Topics:\s*/, '').trim().split(',').map(s => s.trim()).filter(Boolean) || [],
                    practice: lines.find(l => l.includes('Practice:'))?.replace(/.*Practice:\s*/, '').trim() || '',
                    milestone: lines.find(l => l.includes('Milestone:'))?.replace(/.*Milestone:\s*/, '').trim() || '',
                    timeRange: phase.timeRange,
                    duration: phase.duration,
                    isConnectedTo: phaseNum < learningPhases.length ? phaseNum + 1 : null,
                    progress: 0,
                    status: 'pending'
                };
                phases.push(phaseData);
            }
        });

        // Parse resources
        const resourcesSection = sections.find(s => s.startsWith('RESOURCES:'));
        if (resourcesSection) {
            const lines = resourcesSection.split('\n').slice(1);
            resources = {
                essential: lines.find(l => l.includes('Essential Free:'))?.replace(/.*Essential Free:\s*/, '').trim().split(',').map(s => s.trim()).filter(Boolean) || [],
                premium: lines.find(l => l.includes('Premium Options:'))?.replace(/.*Premium Options:\s*/, '').trim().split(',').map(s => s.trim()).filter(Boolean) || [],
                practice: lines.find(l => l.includes('Practice Platforms:'))?.replace(/.*Practice Platforms:\s*/, '').trim().split(',').map(s => s.trim()).filter(Boolean) || []
            };
        }

        // Parse progress tracking
        const trackingSection = sections.find(s => s.startsWith('PROGRESS_TRACKING:'));
        if (trackingSection) {
            const lines = trackingSection.split('\n').slice(1);
            progressTracking = {
                weeklyGoals: lines.find(l => l.includes('Weekly Goals:'))?.replace(/.*Weekly Goals:\s*/, '').trim() || '',
                assessmentMethods: lines.find(l => l.includes('Assessment Methods:'))?.replace(/.*Assessment Methods:\s*/, '').trim().split(',').map(s => s.trim()).filter(Boolean) || [],
                successIndicators: lines.find(l => l.includes('Success Indicators:'))?.replace(/.*Success Indicators:\s*/, '').trim().split(',').map(s => s.trim()).filter(Boolean) || []
            };
        }

        // Generate phase connections
        const phaseConnections = phases.map(phase => ({
            from: phase.id,
            to: phase.isConnectedTo,
            type: phase.isConnectedTo ? 'sequential' : 'final',
            weight: phase.coreTopics?.length || 1
        })).filter(connection => connection.to !== null);

        console.log(`Skill development plan generated with ${learningPhases.length} phases for skill: ${skill}`);

        res.json({
            success: true,
            data: {
                overview,
                phases,
                resources,
                progressTracking,
                phaseConnections,
                metadata: {
                    totalPhases: learningPhases.length,
                    timelineMonths,
                    generatedAt: new Date().toISOString(),
                    modelUsed
                }
            },
            // Legacy support
            skill,
            currentLevel,
            targetLevel,
            timeline,
            learningStyle,
            rawPlan: planText
        });

    } catch (error) {
        console.error('=== Skill Development Plan Generation Error ===');
        console.error('Error details:', {
            name: error.name,
            message: error.message,
            stack: error.stack?.substring(0, 500)
        });
        res.json({ 
            success: false, 
            message: 'Failed to generate skill development plan. Please try again.' 
        });
    }
};

// Helper function to calculate learning phases
const calculateLearningPhases = (currentLevel, targetLevel, timelineMonths) => {
    const levelMap = { 'Beginner': 1, 'Intermediate': 2, 'Advanced': 3, 'Expert': 4 };
    const currentLevelNum = levelMap[currentLevel] || 1;
    const targetLevelNum = levelMap[targetLevel] || 3;
    
    const levelGap = Math.max(1, targetLevelNum - currentLevelNum + 1);
    const phasesNeeded = Math.max(2, Math.min(6, levelGap + 1));
    const monthsPerPhase = Math.ceil(timelineMonths / phasesNeeded);
    
    const phases = [];
    for (let i = 0; i < phasesNeeded; i++) {
        const startMonth = i * monthsPerPhase;
        const endMonth = Math.min((i + 1) * monthsPerPhase, timelineMonths);
        phases.push({
            phaseNumber: i + 1,
            timeRange: `${startMonth}-${endMonth} months`,
            duration: endMonth - startMonth
        });
    }
    
    return phases;
};
