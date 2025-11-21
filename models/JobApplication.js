import mongoose from "mongoose";

const JobApplicationSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
    jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    // Application Status (Recruiter-Only Updates)
    // Only recruiters can update application status through protected endpoints
    status: { 
        type: String, 
        enum: [
            'Application Submitted',
            'Under Review', 
            'Shortlisted',
            'Interview Scheduled',
            'Offer Made',
            'Rejected'
        ], 
        default: 'Application Submitted' 
    },
    priority: {
        type: String,
        enum: ['Low', 'Medium', 'High', 'Urgent'],
        default: 'Medium'
    },
    date: { type: Number, required: true },
    appliedAt: { type: Date, default: Date.now },
    statusUpdatedAt: { type: Date },
    statusHistory: [{
        status: { type: String, required: true },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Company' },
        changedAt: { type: Date, default: Date.now },
        comment: { type: String }
    }],
    
    // Application-specific data (snapshot at time of application)
    applicationDetails: {
        // Personal information at time of application
        personalInfo: {
            fullName: { type: String, required: true },
            email: { type: String, required: true },
            phone: { type: String, required: true },
            location: { type: String }
        },
        
        // Links and professional profiles
        links: {
            linkedinUrl: { type: String },
            githubUrl: { type: String },
            portfolioUrl: { type: String }
        },
        
        // Resume and profile information
        resumeUrl: { type: String },
        profileImage: { type: String },
        
        // Professional Information
        professionalInfo: {
            experience: { type: String },
            currentJobTitle: { type: String },
            currentCompany: { type: String },
            expectedSalary: { type: String },
            noticePeriod: { type: String }
        },
        
        // Qualifications
        qualifications: {
            keySkills: [{ type: String }],
            education: { type: String },
            certifications: { type: String }
        },
        
        // Additional application data
        coverLetter: { type: String },
        availability: { 
            type: String, 
            enum: ['immediate', '1-week', '2-weeks', '1-month', 'flexible'],
            default: 'immediate'
        }
    },
    
    // ATS Analysis Results
    atsResults: {
        score: { type: Number, min: 0, max: 100 },
        keywordMatch: { type: Number, min: 0, max: 100 },
        analyzedAt: { type: Date }
    },
    
    // Interview Management
    interviews: [{
        round: { type: Number, required: true },
        type: { 
            type: String,
            enum: ['screening', 'technical', 'behavioral', 'final', 'hr'],
            required: true
        },
        title: { type: String, required: true },
        description: { type: String },
        scheduledAt: { type: Date, required: true },
        duration: { type: Number, default: 60 }, // in minutes
        timezone: { type: String, default: 'UTC' },
        
        // Meeting details
        meetingPlatform: {
            type: String,
            enum: ['google-meet', 'zoom', 'microsoft-teams', 'phone', 'in-person'],
            default: 'google-meet'
        },
        meetingUrl: { type: String },
        meetingId: { type: String },
        meetingPassword: { type: String },
        dialInNumber: { type: String },
        
        // Interview participants
        interviewers: [{
            name: { type: String, required: true },
            email: { type: String, required: true },
            role: { type: String }
        }],
        
        // Status and feedback
        status: {
            type: String,
            enum: ['scheduled', 'confirmed', 'completed', 'cancelled', 'no-show', 'rescheduled'],
            default: 'scheduled'
        },
        feedback: {
            rating: { type: Number, min: 1, max: 5 },
            strengths: [{ type: String }],
            weaknesses: [{ type: String }],
            technicalSkills: { type: Number, min: 1, max: 5 },
            communication: { type: Number, min: 1, max: 5 },
            culturalFit: { type: Number, min: 1, max: 5 },
            overallRecommendation: {
                type: String,
                enum: ['strong-hire', 'hire', 'no-hire', 'strong-no-hire']
            },
            notes: { type: String },
            nextSteps: { type: String }
        },
        
        createdAt: { type: Date, default: Date.now },
        updatedAt: { type: Date, default: Date.now }
    }],
    
    // Communication and Notes
    communications: [{
        type: {
            type: String,
            enum: ['email', 'phone', 'message', 'note'],
            required: true
        },
        from: {
            type: String,
            enum: ['recruiter', 'candidate', 'system'],
            required: true
        },
        subject: { type: String },
        message: { type: String, required: true },
        sentBy: { type: mongoose.Schema.Types.ObjectId, refPath: 'communications.sentByModel' },
        sentByModel: {
            type: String,
            enum: ['User', 'Company']
        },
        sentAt: { type: Date, default: Date.now },
        isRead: { type: Boolean, default: false }
    }],
    
    // Recruiter notes and internal comments
    recruiterNotes: [{
        note: { type: String, required: true },
        addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Company' },
        addedAt: { type: Date, default: Date.now },
        isPrivate: { type: Boolean, default: true },
        tags: [{ type: String }]
    }],
    
    // Notifications and alerts
    notifications: [{
        type: {
            type: String,
            enum: ['status_change', 'interview_scheduled', 'interview_reminder', 'feedback_added', 'message_received'],
            required: true
        },
        recipient: {
            type: String,
            enum: ['candidate', 'recruiter', 'both'],
            required: true
        },
        message: { type: String, required: true },
        isRead: { type: Boolean, default: false },
        createdAt: { type: Date, default: Date.now }
    }],
    
    // Metadata
    metadata: {
        source: { type: String }, // Where the application came from
        userAgent: { type: String },
        ipAddress: { type: String },
        referrer: { type: String }
    }
}, {
    timestamps: true
})

// Indexes for better performance
JobApplicationSchema.index({ userId: 1, companyId: 1 });
JobApplicationSchema.index({ jobId: 1 });
JobApplicationSchema.index({ status: 1 });
JobApplicationSchema.index({ appliedAt: -1 });
JobApplicationSchema.index({ 'interviews.scheduledAt': 1 });

// Update statusUpdatedAt when status changes
// Note: statusHistory is now managed manually in controllers to avoid duplicates
JobApplicationSchema.pre('save', function(next) {
    if (this.isModified('status')) {
        this.statusUpdatedAt = new Date();
        
        // Only add to status history if it's a new application (no existing history)
        // For status updates, controllers will handle adding to statusHistory manually
        if (!this.statusHistory || this.statusHistory.length === 0) {
            this.statusHistory = [{
                status: this.status,
                changedAt: new Date()
            }];
        }
    }
    next();
});

// Helper method to add notifications
JobApplicationSchema.methods.addNotification = function(type, message, recipient = 'both') {
    this.notifications.push({
        type,
        message,
        recipient,
        createdAt: new Date(),
        isRead: false
    });
};

// Virtual for application age
JobApplicationSchema.virtual('applicationAge').get(function() {
    const now = new Date();
    const diffTime = Math.abs(now - this.appliedAt);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
    return diffDays;
});

// Virtual for next interview
JobApplicationSchema.virtual('nextInterview').get(function() {
    const upcoming = this.interviews
        .filter(interview => 
            interview.status === 'scheduled' && 
            new Date(interview.scheduledAt) > new Date()
        )
        .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));
    
    return upcoming.length > 0 ? upcoming[0] : null;
});

// Method to add a new communication
JobApplicationSchema.methods.addCommunication = function(type, from, message, sentBy, sentByModel, subject = null) {
    this.communications.push({
        type,
        from,
        subject,
        message,
        sentBy,
        sentByModel
    });
    return this.save();
};

// Method to schedule an interview
JobApplicationSchema.methods.scheduleInterview = function(interviewData) {
    const round = this.interviews.length + 1;
    this.interviews.push({
        round,
        ...interviewData
    });
    return this.save();
};

const JobApplication = mongoose.model('JobApplication', JobApplicationSchema)

export default JobApplication