import Job from "../models/Job.js"
import JobApplication from "../models/JobApplication.js"
import User from "../models/User.js"
import { v2 as cloudinary } from "cloudinary"
import bcrypt from "bcrypt"
import jwt from "jsonwebtoken"
import generateToken from "../utils/generateToken.js"

// Register User
export const registerUser = async (req, res) => {
    try {
        const { name, email, password } = req.body

        if (!name || !email || !password) {
            return res.json({ success: false, message: 'Please fill all fields' })
        }

        // Check if user already exists
        const existingUser = await User.findOne({ email })
        if (existingUser) {
            return res.json({ success: false, message: 'User already exists' })
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10)

        // Create user
        const user = await User.create({
            name,
            email,
            password: hashedPassword
        })

        // Generate token
        const token = generateToken(user._id)

        // Remove password from response
        const { password: _, ...userWithoutPassword } = user.toObject()

        res.json({
            success: true,
            message: 'User registered successfully',
            user: userWithoutPassword,
            token
        })

    } catch (error) {
        res.json({ success: false, message: error.message })
    }
}

// Login User
export const loginUser = async (req, res) => {
    try {
        const { email, password } = req.body

        if (!email || !password) {
            return res.json({ success: false, message: 'Please fill all fields' })
        }

        // Find user
        const user = await User.findOne({ email })
        if (!user) {
            return res.json({ success: false, message: 'Invalid credentials' })
        }

        // Check password
        const isMatch = await bcrypt.compare(password, user.password)
        if (!isMatch) {
            return res.json({ success: false, message: 'Invalid credentials' })
        }

        // Generate token
        const token = generateToken(user._id)

        // Remove password from response
        const { password: _, ...userWithoutPassword } = user.toObject()

        res.json({
            success: true,
            message: 'Login successful',
            user: userWithoutPassword,
            token
        })

    } catch (error) {
        res.json({ success: false, message: error.message })
    }
}

// Get User Data
export const getUserData = async (req, res) => {

    const userId = req.user.id

    try {

        const user = await User.findById(userId).select('-password')

        if (!user) {
            return res.json({ success: false, message: 'User Not Found' })
        }

        res.json({ success: true, user })

    } catch (error) {
        res.json({ success: false, message: error.message })
    }

}

// Update User Profile
export const updateUserProfile = async (req, res) => {
    try {
        const userId = req.user.id
        const updateData = req.body

        // Remove sensitive fields that shouldn't be updated via this endpoint
        delete updateData.password
        delete updateData.email // Email should not be changed via profile update
        delete updateData._id

        const user = await User.findByIdAndUpdate(
            userId, 
            updateData, 
            { new: true, runValidators: true }
        ).select('-password')

        if (!user) {
            return res.json({ success: false, message: 'User not found' })
        }

        res.json({ 
            success: true, 
            message: 'Profile updated successfully',
            user 
        })

    } catch (error) {
        console.error('Update profile error:', error)
        res.json({ success: false, message: error.message })
    }
}


// Apply For Job
export const applyForJob = async (req, res) => {

    const { jobId, applicationDetails } = req.body

    const userId = req.user.id

    try {

        // Extra security check: Ensure this is a user (not a company)
        if (!req.user) {
            return res.json({ success: false, message: 'Recruiters cannot apply to jobs.' })
        }

        // Verify user exists and is actually a User (not Company)
        const user = await User.findById(userId)
        if (!user) {
            return res.json({ success: false, message: 'Recruiters cannot apply to jobs.' })
        }

        const isAlreadyApplied = await JobApplication.find({ jobId, userId })

        if (isAlreadyApplied.length > 0) {
            return res.json({ success: false, message: 'Already Applied' })
        }

        const jobData = await Job.findById(jobId)

        if (!jobData) {
            return res.json({ success: false, message: 'Job Not Found' })
        }

        // Handle simplified application details
        if (applicationDetails) {
            const updateData = {};

            // Update user profile with essential information
            if (applicationDetails.personalInfo) {
                const { fullName, phone } = applicationDetails.personalInfo;
                if (fullName && fullName !== user.name) updateData.name = fullName;
                if (phone) updateData.phone = phone;
            }

            // Update optional links in user profile
            if (applicationDetails.links) {
                const { linkedinUrl, githubUrl, portfolioUrl } = applicationDetails.links;
                if (linkedinUrl) updateData.linkedinUrl = linkedinUrl;
                if (githubUrl) updateData.githubUrl = githubUrl;
                if (portfolioUrl) updateData.portfolioUrl = portfolioUrl;
            }

            // Update user profile if there are changes
            if (Object.keys(updateData).length > 0) {
                await User.findByIdAndUpdate(userId, updateData);
            }
        }

        // Create simplified application data structure
        const applicationData = {
            companyId: jobData.companyId,
            userId,
            jobId,
            date: Date.now(),
            // Simplified application details structure
            applicationDetails: {
                personalInfo: {
                    fullName: applicationDetails?.personalInfo?.fullName || user.name,
                    email: applicationDetails?.personalInfo?.email || user.email,
                    phone: applicationDetails?.personalInfo?.phone || user.phone || '',
                    location: applicationDetails?.personalInfo?.location || user.location || ''
                },
                links: {
                    linkedinUrl: applicationDetails?.links?.linkedinUrl || user.linkedinUrl || '',
                    githubUrl: applicationDetails?.links?.githubUrl || user.githubUrl || '',
                    portfolioUrl: applicationDetails?.links?.portfolioUrl || user.portfolioUrl || ''
                },
                // Resume and profile image
                resumeUrl: user.resume || '',
                profileImage: user.image || '',
                // Keep minimal professional info for compatibility
                professionalInfo: {
                    experience: user.experience || 'Not specified',
                    currentJobTitle: user.currentJobTitle || 'Not specified',
                    currentCompany: user.currentCompany || 'Not specified',
                    expectedSalary: user.expectedSalary || '',
                    noticePeriod: user.noticePeriod || ''
                },
                qualifications: {
                    keySkills: user.keySkills || [],
                    education: user.education || 'Not specified',
                    certifications: user.certifications || ''
                },
                availability: user.availability || 'immediate',
                coverLetter: applicationDetails?.coverLetter || ''
            }
        };

        await JobApplication.create(applicationData);

        res.json({ success: true, message: 'Applied Successfully' })

    } catch (error) {
        console.error('Apply for job error:', error);
        res.json({ success: false, message: error.message })
    }

}

// Get User Applied Applications Data
export const getUserJobApplications = async (req, res) => {

    try {

        const userId = req.user.id

        const applications = await JobApplication.find({ userId })
            .populate('companyId', 'name email image')
            .populate('jobId', 'title description location category level salary')
            .exec()

        if (!applications) {
            return res.json({ success: false, message: 'No job applications found for this user.' })
        }

        return res.json({ success: true, applications })

    } catch (error) {
        res.json({ success: false, message: error.message })
    }

}

// Update User Resume
export const updateUserResume = async (req, res) => {
    try {

        const userId = req.user.id

        const resumeFile = req.file

        const userData = await User.findById(userId)

        if (resumeFile) {
            const resumeUpload = await cloudinary.uploader.upload(resumeFile.path)
            userData.resume = resumeUpload.secure_url
        }

        await userData.save()

        return res.json({ success: true, message: 'Resume Updated' })

    } catch (error) {

        res.json({ success: false, message: error.message })

    }
}

// Update User Profile Picture
export const updateUserProfilePicture = async (req, res) => {
    try {

        const userId = req.user.id

        const profilePictureFile = req.file

        const userData = await User.findById(userId)

        if (profilePictureFile) {
            const profilePictureUpload = await cloudinary.uploader.upload(profilePictureFile.path)
            userData.image = profilePictureUpload.secure_url
        }

        await userData.save()

        return res.json({ success: true, message: 'Profile Picture Updated' })

    } catch (error) {

        res.json({ success: false, message: error.message })

    }
}