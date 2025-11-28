import Job from "../models/Job.js"
import JobApplication from "../models/JobApplication.js"
import mongoose from "mongoose"
import { emitNotification } from "../utils/socket.js"

// Get company applications with enhanced filtering and search
export const getCompanyApplications = async (req, res) => {
    try {
        console.log('Fetching company applications...');
        const companyId = req.company._id;
        const {
            status,
            priority,
            jobId,
            search,
            sortBy = 'appliedAt',
            sortOrder = 'desc',
            page = 1,
            limit = 20
        } = req.query;

        // Build filter query
        const filter = { companyId };

        if (status && status !== 'all') {
            filter.status = status;
        }

        if (priority && priority !== 'all') {
            filter.priority = priority;
        }

        if (jobId) {
            filter.jobId = jobId;
        }

        // Search functionality
        let searchQuery = {};
        if (search && search.trim() !== '') {
            searchQuery = {
                $or: [
                    { 'userId.name': { $regex: search, $options: 'i' } },
                    { 'userId.email': { $regex: search, $options: 'i' } },
                    { 'jobId.title': { $regex: search, $options: 'i' } }
                ]
            };
        }

        const finalQuery = { ...filter, ...searchQuery };

        console.log('Query filters:', finalQuery);
        console.log('Sort options:', { [sortBy]: sortOrder === 'desc' ? -1 : 1 });

        // Calculate pagination
        const skip = (parseInt(page) - 1) * parseInt(limit);

        // Fetch applications with pagination
        const applications = await JobApplication.find(finalQuery)
            .populate({
                path: 'userId',
                select: 'name email image resume phone location experience currentJobTitle currentCompany expectedSalary noticePeriod keySkills education certifications portfolioUrl linkedinUrl githubUrl availability'
            })
            .populate({
                path: 'jobId',
                select: 'title category location type level'
            })
            .sort({ [sortBy]: sortOrder === 'desc' ? -1 : 1 })
            .skip(skip)
            .limit(parseInt(limit))
            .lean();

        // Get total count for pagination
        const totalApplications = await JobApplication.countDocuments(finalQuery);

        // Calculate stats using simplified status flow
        const stats = {
            total: totalApplications,
            pending: await JobApplication.countDocuments({ ...filter, status: { $in: ['Application Submitted', 'Under Review'] } }),
            interviewed: await JobApplication.countDocuments({ ...filter, status: 'Interview Scheduled' }),
            hired: await JobApplication.countDocuments({ ...filter, status: 'Offer Made' }),
            rejected: await JobApplication.countDocuments({ ...filter, status: 'Rejected' })
        };

        console.log('Applications fetched successfully:', {
            count: applications.length,
            totalPages: Math.ceil(totalApplications / parseInt(limit)),
            currentPage: parseInt(page),
            stats
        });

        // Debug: Log application details
        if (applications.length > 0) {
            console.log('Sample application data:', {
                id: applications[0]._id,
                applicationDetails: applications[0].applicationDetails,
                userId: applications[0].userId ? {
                    name: applications[0].userId.name,
                    image: applications[0].userId.image,
                    resume: applications[0].userId.resume
                } : 'No userId populated'
            });
        }

        res.json({
            success: true,
            applications,
            stats,
            pagination: {
                currentPage: parseInt(page),
                totalPages: Math.ceil(totalApplications / parseInt(limit)),
                totalItems: totalApplications,
                limit: parseInt(limit)
            }
        });

    } catch (error) {
        console.error('Error fetching company applications:', error);
        res.json({
            success: false,
            message: 'Failed to fetch applications'
        });
    }
};

// Create a new job
export const createJob = async (req, res) => {
    try {
        // Debug info
        console.log('Create job request received');
        console.log('Headers:', req.headers);
        console.log('Body:', req.body);
        console.log('Company auth:', req.company ? req.company._id : 'Not authenticated');

        // Check if body is empty or undefined
        if (!req.body) {
            console.log('Empty request body');
            return res.json({ success: false, message: 'Request body is missing' });
        }

        const { title, description, location, category, level, salary, requirements, benefits } = req.body;

        // Log received data
        console.log('Received job data:', { title, description, location, category, level, salary, requirements, benefits });

        // Check required fields
        if (!title || !description || !location || !category || !level || salary === undefined) {
            console.log('Missing required fields');
            return res.json({
                success: false,
                message: 'Please fill all required fields: title, description, location, category, level, and salary'
            });
        }

        const companyId = req.company._id;
        console.log('Company ID from auth:', companyId);

        const jobData = {
            title,
            description,
            location,
            category,
            level,
            salary: Number(salary),
            requirements: requirements || [],
            benefits: benefits || [],
            companyId,
            date: Date.now()
        };

        console.log('Creating job with data:', jobData);

        const newJob = new Job(jobData);
        await newJob.save();

        console.log('Job created successfully:', newJob._id);
        res.json({ success: true, message: 'Job posted successfully', job: newJob });

    } catch (error) {
        console.error('Error creating job:', error);
        res.json({ success: false, message: 'Server error: ' + error.message });
    }
};

// Get all jobs with filtering
export const getJobs = async (req, res) => {
    try {
        const { search, location, category, level } = req.query;

        console.log('Fetching jobs with query:', req.query);

        // Build query object - Use 'visible' not 'visibility'
        let query = { visible: true }; // Only show visible jobs

        if (search) {
            query.$or = [
                { title: { $regex: search, $options: 'i' } },
                { description: { $regex: search, $options: 'i' } },
                { 'companyId.name': { $regex: search, $options: 'i' } }
            ];
        }

        if (location) {
            query.location = { $regex: location, $options: 'i' };
        }

        if (category) {
            query.category = category;
        }

        if (level) {
            query.level = level;
        }

        console.log('Final query:', query);

        const jobs = await Job.find(query)
            .populate('companyId', 'name email image')
            .sort({ date: -1 });

        console.log('Jobs found:', jobs.length);

        res.json({ success: true, jobs });

    } catch (error) {
        console.error('Error fetching jobs:', error);
        res.json({ success: false, message: 'Failed to fetch jobs' });
    }
};

// Get job by ID
export const getJobById = async (req, res) => {
    try {
        const { id } = req.params;
        const job = await Job.findById(id).populate('companyId', 'name email image');

        if (!job) {
            return res.json({ success: false, message: 'Job not found' });
        }

        res.json({ success: true, job });

    } catch (error) {
        console.error('Error fetching job:', error);
        res.json({ success: false, message: 'Failed to fetch job' });
    }
};

// Get jobs posted by company with application counts
export const getCompanyJobs = async (req, res) => {
    try {
        console.log('getCompanyJobs function called');
        console.log('Company from req:', req.company?._id);

        if (!req.company || !req.company._id) {
            console.log('No company found in request');
            return res.json({ success: false, message: 'Company not authenticated' });
        }

        const companyId = req.company._id;
        console.log('Fetching jobs for company ID:', companyId);

        const jobs = await Job.find({ companyId })
            .sort({ date: -1 })
            .lean();

        console.log('Found jobs:', jobs.length);

        // Get application counts for each job
        const jobsWithApplications = await Promise.all(jobs.map(async (job) => {
            const applicationCount = await JobApplication.countDocuments({ jobId: job._id });
            console.log(`Job ${job._id}: ${applicationCount} applications`);

            return {
                ...job,
                applicationCount
            };
        }));

        console.log('Jobs with application counts calculated');

        res.json({
            success: true,
            jobs: jobsWithApplications
        });

    } catch (error) {
        console.error('Error fetching company jobs:', error);
        res.json({ success: false, message: 'Failed to fetch jobs' });
    }
};

// Toggle job visibility
export const toggleJobVisibility = async (req, res) => {
    try {
        const { id } = req.params;
        const companyId = req.company._id;

        console.log('Toggle visibility for job:', id, 'by company:', companyId);

        const job = await Job.findOne({ _id: id, companyId });

        if (!job) {
            return res.json({ success: false, message: 'Job not found or unauthorized' });
        }

        job.visible = !job.visible;
        await job.save();

        console.log('Job visibility toggled to:', job.visible);

        res.json({
            success: true,
            message: `Job ${job.visible ? 'made visible' : 'hidden'}`,
            visibility: job.visible
        });

    } catch (error) {
        console.error('Error toggling job visibility:', error);
        res.json({ success: false, message: 'Failed to update job visibility' });
    }
};

// Delete job
export const deleteJob = async (req, res) => {
    try {
        const { id } = req.params;
        const companyId = req.company._id;

        console.log('Deleting job:', id, 'by company:', companyId);

        const job = await Job.findOneAndDelete({ _id: id, companyId });

        if (!job) {
            return res.json({ success: false, message: 'Job not found or unauthorized' });
        }

        console.log('Job deleted successfully');

        res.json({
            success: true,
            message: 'Job deleted successfully'
        });

    } catch (error) {
        console.error('Error deleting job:', error);
        res.json({ success: false, message: 'Failed to delete job' });
    }
};

// Update application status with enhanced tracking (RECRUITER-ONLY)
// This endpoint is protected by protectCompany middleware - only recruiters can update status
export const updateApplicationStatus = async (req, res) => {
    try {
        const { applicationId } = req.params;
        const { status, comment, priority } = req.body;
        const companyId = req.company?._id;

        console.log('=== UPDATE APPLICATION STATUS DEBUG ===');
        console.log('Application ID:', applicationId);
        console.log('Request body:', { status, comment, priority });
        console.log('Company ID:', companyId);
        console.log('Company object:', req.company);
        console.log('Headers:', req.headers);

        if (!companyId) {
            console.log('❌ No company ID found - authentication may have failed');
            return res.json({
                success: false,
                message: 'Authentication failed - no company found'
            });
        }

        // Validate ObjectId format
        if (!mongoose.Types.ObjectId.isValid(applicationId)) {
            console.log('❌ Invalid application ID format:', applicationId);
            return res.json({
                success: false,
                message: 'Invalid application ID format'
            });
        }

        // Valid status options for simplified pipeline (Recruiter-Only Updates)
        const validStatuses = [
            'Application Submitted',
            'Under Review',
            'Shortlisted',
            'Interview Scheduled',
            'Offer Made',
            'Rejected'
        ];

        if (status && !validStatuses.includes(status)) {
            return res.json({
                success: false,
                message: `Invalid status. Valid options: ${validStatuses.join(', ')}`
            });
        }

        console.log('🔍 Searching for application with:', { _id: applicationId, companyId });

        const application = await JobApplication.findOne({
            _id: applicationId,
            companyId
        });

        console.log('📝 Application found:', !!application);
        if (application) {
            console.log('Application details:', {
                id: application._id,
                currentStatus: application.status,
                companyId: application.companyId
            });
        }

        if (!application) {
            console.log('❌ Application not found for company:', companyId);
            return res.json({
                success: false,
                message: 'Application not found or you do not have permission to update it'
            });
        }

        // Update status and priority
        const oldStatus = application.status;
        if (status) application.status = status;
        if (priority) application.priority = priority;

        // Add to status history with comment
        if (status && status !== oldStatus) {
            application.statusHistory.push({
                status: status,
                changedBy: companyId,
                changedAt: new Date(),
                comment: comment || null
            });

            // Add notification for status change
            const notification = {
                type: 'status_change',
                recipient: 'candidate',
                message: `Your application status has been updated to: ${status}${comment ? `. Comment: ${comment}` : ''}`,
                createdAt: new Date()
            };
            application.notifications.push(notification);

            // Emit real-time notification to user
            try {
                emitNotification('user', application.userId, {
                    _id: application.notifications[application.notifications.length - 1]._id,
                    ...notification,
                    applicationId: application._id
                });
            } catch (socketError) {
                console.error('❌ Failed to emit socket notification:', socketError);
                // Don't fail the request just because socket failed
            }
        }

        // Save without validation to avoid required field issues during status updates
        await application.save({ validateBeforeSave: false });

        // Return updated application
        const updatedApplication = await JobApplication.findById(applicationId)
            .populate('userId', 'name email profilePicture')
            .populate('jobId', 'title location category');

        console.log('Application status updated successfully');
        res.json({
            success: true,
            message: 'Application status updated successfully',
            application: updatedApplication
        });

    } catch (error) {
        console.error('Error updating application status:', error);
        console.error('Error details:', {
            message: error.message,
            stack: error.stack,
            applicationId: req.params?.applicationId,
            companyId: req.company?._id,
            requestBody: req.body
        });
        res.json({
            success: false,
            message: `Failed to update application status: ${error.message}`
        });
    }
};

// Debug endpoint to check all jobs in database
export const debugJobs = async (req, res) => {
    try {
        console.log('Debug: Fetching all jobs from database...');

        const allJobs = await Job.find({}).populate('companyId', 'name email image');
        const visibleJobs = await Job.find({ visible: true }).populate('companyId', 'name email image');

        console.log('Debug: Total jobs in database:', allJobs.length);
        console.log('Debug: Visible jobs in database:', visibleJobs.length);

        res.json({
            success: true,
            debug: {
                totalJobs: allJobs.length,
                visibleJobs: visibleJobs.length,
                allJobs: allJobs,
                visibleJobsData: visibleJobs
            }
        });

    } catch (error) {
        console.error('Debug error:', error);
        res.json({ success: false, message: 'Debug failed: ' + error.message });
    }
};