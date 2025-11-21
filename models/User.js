import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    resume: { type: String },
    image: { type: String },
    
    // Additional profile fields for candidate information
    phone: { type: String },
    location: { type: String },
    
    // Professional Information
    experience: { type: String }, // e.g., "3-5", "5-8", etc.
    currentJobTitle: { type: String },
    currentCompany: { type: String },
    expectedSalary: { type: String },
    noticePeriod: { type: String },
    
    // Skills and Qualifications
    keySkills: [{ type: String }], // Array of skills
    education: { type: String },
    certifications: { type: String },
    
    // Social Media and Portfolio
    portfolioUrl: { type: String },
    linkedinUrl: { type: String },
    githubUrl: { type: String },
    
    // Availability
    availability: { 
        type: String, 
        enum: ['immediate', '1-week', '2-weeks', '1-month', 'flexible'],
        default: 'immediate'
    },
    
    // Chat and Presence fields
    lastSeen: {
        type: Date,
        default: Date.now
    },
    isOnline: {
        type: Boolean,
        default: false
    },
    socketId: {
        type: String,
        default: null
    }
}, {
    timestamps: true
})

const User = mongoose.model('User', userSchema)

export default User;