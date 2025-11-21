import JobApplication from "../models/JobApplication.js";
import { generateMeetingLink } from '../utils/meetingUtils.js';
import { emitNotification } from '../utils/socket.js';

// Schedule an interview
export const scheduleInterview = async (req, res) => {
    try {
        const { applicationId } = req.params;
        const {
            type,
            title,
            description,
            scheduledAt,
            duration,
            timezone,
            meetingPlatform,
            interviewers
        } = req.body;
        const companyId = req.company._id;

        console.log('Scheduling interview:', { applicationId, type, title, scheduledAt });

        const application = await JobApplication.findOne({ 
            _id: applicationId, 
            companyId 
        }).populate('userId', 'name email').populate('jobId', 'title');

        if (!application) {
            return res.json({ 
                success: false, 
                message: 'Application not found' 
            });
        }

        // Generate meeting details based on platform
        let meetingDetails = {};
        try {
            meetingDetails = await generateMeetingLink(meetingPlatform, {
                title: `${title} - ${application.jobId.title}`,
                description,
                scheduledAt: new Date(scheduledAt),
                duration: duration || 60,
                attendees: [
                    application.userId.email,
                    ...interviewers.map(i => i.email)
                ]
            });
        } catch (meetingError) {
            console.warn('Failed to generate meeting link:', meetingError.message);
            // Continue without meeting link
        }

        // Create interview object
        const interviewData = {
            type,
            title,
            description: description || '',
            scheduledAt: new Date(scheduledAt),
            duration: duration || 60,
            timezone: timezone || 'UTC',
            meetingPlatform,
            ...meetingDetails, // Contains meetingUrl, meetingId, etc.
            interviewers: interviewers || [],
            status: 'scheduled'
        };

        // Add interview to application
        const round = application.interviews.length + 1;
        application.interviews.push({
            round,
            ...interviewData
        });

        // Add notification
        const formatDateDMY = (d) => {
            const dt = new Date(d);
            return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(dt);
        };

        const notification = {
            type: 'interview_scheduled',
            recipient: 'candidate',
            message: `An interview has been scheduled for ${formatDateDMY(scheduledAt)} at ${new Date(scheduledAt).toLocaleTimeString()}`,
            createdAt: new Date()
        };
        application.notifications.push(notification);

        // Update application status to Interview Scheduled (simplified flow)
        application.status = 'Interview Scheduled';

        await application.save();

        // Emit real-time notification to user
        emitNotification('user', application.userId._id, {
            _id: application.notifications[application.notifications.length - 1]._id,
            ...notification,
            applicationId: application._id
        });

        // Return the newly created interview
        const updatedApplication = await JobApplication.findById(applicationId)
            .populate('userId', 'name email')
            .populate('jobId', 'title location');

        const newInterview = updatedApplication.interviews[updatedApplication.interviews.length - 1];

        res.json({ 
            success: true, 
            message: 'Interview scheduled successfully',
            interview: newInterview,
            application: updatedApplication
        });

    } catch (error) {
        console.error('Error scheduling interview:', error);
        res.json({ 
            success: false, 
            message: 'Failed to schedule interview' 
        });
    }
};

// Update interview status and feedback
export const updateInterview = async (req, res) => {
    try {
        const { applicationId, interviewId } = req.params;
        const {
            status,
            feedback,
            rescheduleData
        } = req.body;
        const companyId = req.company._id;

        console.log('Updating interview:', { applicationId, interviewId, status });

        const application = await JobApplication.findOne({ 
            _id: applicationId, 
            companyId 
        });

        if (!application) {
            return res.json({ 
                success: false, 
                message: 'Application not found' 
            });
        }

        const interview = application.interviews.id(interviewId);
        if (!interview) {
            return res.json({ 
                success: false, 
                message: 'Interview not found' 
            });
        }

        // Update interview status
        if (status) {
            interview.status = status;
            interview.updatedAt = new Date();

            // Handle rescheduling
            if (status === 'rescheduled' && rescheduleData) {
                interview.scheduledAt = new Date(rescheduleData.scheduledAt);
                interview.duration = rescheduleData.duration || interview.duration;
                interview.status = 'scheduled'; // Reset to scheduled after reschedule
                
                // Generate new meeting link if needed
                try {
                    const meetingDetails = await generateMeetingLink(interview.meetingPlatform, {
                        title: interview.title,
                        description: interview.description,
                        scheduledAt: interview.scheduledAt,
                        duration: interview.duration,
                        attendees: interview.interviewers.map(i => i.email)
                    });
                    
                    interview.meetingUrl = meetingDetails.meetingUrl;
                    interview.meetingId = meetingDetails.meetingId;
                } catch (meetingError) {
                    console.warn('Failed to update meeting link:', meetingError.message);
                }
            }
        }

        // Update feedback
        if (feedback) {
            interview.feedback = { ...interview.feedback, ...feedback };
        }

        // Update application status based on interview completion
        if (status === 'completed') {
            // For completed interviews, keep status as Interview Scheduled
            // Recruiter will manually update to next step (Offer Made or Rejected)
            // application.status remains 'Interview Scheduled'
        }

        // Add notification for important status changes
        if (status === 'completed' || status === 'rescheduled' || status === 'cancelled') {
            let message = '';
            switch (status) {
                case 'completed':
                    message = `Your ${interview.type} interview has been completed. You'll hear back from us soon.`;
                    break;
                case 'rescheduled':
                    // Format as day month year (e.g., 30 Sep 2025)
                    const fmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
                    message = `Your ${interview.type} interview has been rescheduled to ${fmt.format(interview.scheduledAt)} at ${interview.scheduledAt.toLocaleTimeString()}.`;
                    break;
                    break;
                case 'cancelled':
                    message = `Your ${interview.type} interview has been cancelled. We'll contact you if we need to reschedule.`;
                    break;
            }
            
            if (message) {
                const notification = {
                    type: 'interview_reminder',
                    recipient: 'candidate',
                    message,
                    createdAt: new Date()
                };
                application.notifications.push(notification);

                // Save first to get the notification _id
                await application.save();

                // Emit real-time notification to user
                emitNotification('user', application.userId, {
                    _id: application.notifications[application.notifications.length - 1]._id,
                    ...notification,
                    applicationId: application._id
                });
            } else {
                await application.save();
            }
        }

        res.json({ 
            success: true, 
            message: 'Interview updated successfully',
            interview,
            application
        });

    } catch (error) {
        console.error('Error updating interview:', error);
        res.json({ 
            success: false, 
            message: 'Failed to update interview' 
        });
    }
};

// Get all interviews for a company (calendar view)
export const getCompanyInterviews = async (req, res) => {
    try {
        const companyId = req.company._id;
        const { 
            startDate, 
            endDate, 
            status,
            type 
        } = req.query;

        console.log('Fetching company interviews:', { companyId, startDate, endDate });

        // Build filter
        const filter = { companyId };
        
        // Add date range filter for interviews
        const dateFilter = {};
        if (startDate) dateFilter.$gte = new Date(startDate);
        if (endDate) dateFilter.$lte = new Date(endDate);
        
        if (Object.keys(dateFilter).length > 0) {
            filter['interviews.scheduledAt'] = dateFilter;
        }

        const applications = await JobApplication.find(filter)
            .populate('userId', 'name email profilePicture')
            .populate('jobId', 'title location')
            .select('interviews userId jobId applicationDetails');

        // Extract and flatten interviews
        const interviews = [];
        applications.forEach(app => {
            app.interviews.forEach(interview => {
                // Apply filters
                if (status && interview.status !== status) return;
                if (type && interview.type !== type) return;
                
                interviews.push({
                    ...interview.toObject(),
                    applicationId: app._id,
                    candidate: {
                        name: app.applicationDetails?.personalInfo?.fullName || app.userId?.name,
                        email: app.applicationDetails?.personalInfo?.email || app.userId?.email,
                        profilePicture: app.userId?.profilePicture
                    },
                    job: {
                        title: app.jobId?.title,
                        location: app.jobId?.location
                    }
                });
            });
        });

        // Sort by scheduled date
        interviews.sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));

        res.json({ 
            success: true, 
            interviews,
            total: interviews.length
        });

    } catch (error) {
        console.error('Error fetching company interviews:', error);
        res.json({ 
            success: false, 
            message: 'Failed to fetch interviews' 
        });
    }
};

// Add recruiter note to application
export const addRecruiterNote = async (req, res) => {
    try {
        const { applicationId } = req.params;
        const { note, isPrivate, tags } = req.body;
        const companyId = req.company._id;

        console.log('Adding recruiter note:', { applicationId, note });

        const application = await JobApplication.findOne({ 
            _id: applicationId, 
            companyId 
        });

        if (!application) {
            return res.json({ 
                success: false, 
                message: 'Application not found' 
            });
        }

        application.recruiterNotes.push({
            note,
            addedBy: companyId,
            addedAt: new Date(),
            isPrivate: isPrivate !== false, // Default to private
            tags: tags || []
        });

        await application.save();

        res.json({ 
            success: true, 
            message: 'Note added successfully',
            note: application.recruiterNotes[application.recruiterNotes.length - 1]
        });

    } catch (error) {
        console.error('Error adding recruiter note:', error);
        res.json({ 
            success: false, 
            message: 'Failed to add note' 
        });
    }
};

// Get detailed application information
export const getApplicationDetails = async (req, res) => {
    try {
        const { applicationId } = req.params;
        const companyId = req.company._id;

        console.log('Fetching application details:', { applicationId });

        const application = await JobApplication.findOne({ 
            _id: applicationId, 
            companyId 
        })
        .populate('userId', 'name email profilePicture resume phone')
        .populate('jobId', 'title location category level salary description')
        .populate('statusHistory.changedBy', 'name')
        .populate('recruiterNotes.addedBy', 'name');

        if (!application) {
            return res.json({ 
                success: false, 
                message: 'Application not found' 
            });
        }

        res.json({ 
            success: true, 
            application
        });

    } catch (error) {
        console.error('Error fetching application details:', error);
        res.json({ 
            success: false, 
            message: 'Failed to fetch application details' 
        });
    }
};

// Bulk update applications
export const bulkUpdateApplications = async (req, res) => {
    try {
        const { applicationIds, action, data } = req.body;
        const companyId = req.company._id;

        console.log('Bulk updating applications:', { applicationIds, action });

        if (!applicationIds || !Array.isArray(applicationIds) || applicationIds.length === 0) {
            return res.json({ 
                success: false, 
                message: 'Application IDs are required' 
            });
        }

        const applications = await JobApplication.find({
            _id: { $in: applicationIds },
            companyId
        });

        if (applications.length === 0) {
            return res.json({ 
                success: false, 
                message: 'No applications found' 
            });
        }

        let updateResults = [];

        for (const app of applications) {
            try {
                switch (action) {
                    case 'updateStatus':
                        if (data.status) {
                            const oldStatus = app.status;
                            app.status = data.status;
                            
                            if (data.status !== oldStatus) {
                                app.statusHistory.push({
                                    status: data.status,
                                    changedBy: companyId,
                                    changedAt: new Date(),
                                    comment: data.comment || 'Bulk status update'
                                });
                            }
                        }
                        break;
                        
                    case 'updatePriority':
                        if (data.priority) {
                            app.priority = data.priority;
                        }
                        break;
                        
                    case 'addNote':
                        if (data.note) {
                            app.recruiterNotes.push({
                                note: data.note,
                                addedBy: companyId,
                                addedAt: new Date(),
                                isPrivate: true,
                                tags: ['bulk-update']
                            });
                        }
                        break;
                        
                    default:
                        throw new Error(`Unknown action: ${action}`);
                }

                await app.save();
                updateResults.push({ applicationId: app._id, success: true });
                
            } catch (error) {
                console.error(`Error updating application ${app._id}:`, error);
                updateResults.push({ 
                    applicationId: app._id, 
                    success: false, 
                    error: error.message 
                });
            }
        }

        const successCount = updateResults.filter(r => r.success).length;
        const failCount = updateResults.filter(r => !r.success).length;

        res.json({ 
            success: true, 
            message: `Bulk update completed: ${successCount} success, ${failCount} failed`,
            results: updateResults
        });

    } catch (error) {
        console.error('Error in bulk update:', error);
        res.json({ 
            success: false, 
            message: 'Failed to perform bulk update' 
        });
    }
};

// Get notifications for company
export const getCompanyNotifications = async (req, res) => {
    try {
        const companyId = req.company._id;

        // Find all applications for this company with unread notifications
        const applications = await JobApplication.find({ 
            companyId,
            'notifications.recipient': { $in: ['recruiter', 'both'] }
        })
        .select('notifications')
        .sort({ 'notifications.createdAt': -1 });

        // Extract and flatten notifications
        const notifications = [];
        applications.forEach(app => {
            app.notifications
                .filter(notification => 
                    ['recruiter', 'both'].includes(notification.recipient)
                )
                .forEach(notification => {
                    notifications.push({
                        _id: notification._id,
                        type: notification.type,
                        message: notification.message,
                        isRead: notification.isRead,
                        createdAt: notification.createdAt,
                        applicationId: app._id
                    });
                });
        });

        // Sort by creation date (newest first)
        notifications.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        // Limit to last 50 notifications
        const limitedNotifications = notifications.slice(0, 50);

        res.json({ 
            success: true, 
            notifications: limitedNotifications
        });

    } catch (error) {
        console.error('Error fetching company notifications:', error);
        res.json({ 
            success: false, 
            message: 'Failed to fetch notifications' 
        });
    }
};

// Get notifications for user
export const getUserNotifications = async (req, res) => {
    try {
        const userId = req.user._id;

        // Find all applications for this user with notifications
        const applications = await JobApplication.find({ 
            userId,
            'notifications.recipient': { $in: ['candidate', 'both'] }
        })
        .populate('jobId', 'title')
        .populate('companyId', 'name')
        .select('notifications jobId companyId')
        .sort({ 'notifications.createdAt': -1 });

        // Extract and flatten notifications
        const notifications = [];
        applications.forEach(app => {
            app.notifications
                .filter(notification => 
                    ['candidate', 'both'].includes(notification.recipient)
                )
                .forEach(notification => {
                    notifications.push({
                        _id: notification._id,
                        type: notification.type,
                        message: notification.message,
                        isRead: notification.isRead,
                        createdAt: notification.createdAt,
                        applicationId: app._id,
                        jobTitle: app.jobId?.title,
                        companyName: app.companyId?.name
                    });
                });
        });

        // Sort by creation date (newest first)
        notifications.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        // Limit to last 50 notifications
        const limitedNotifications = notifications.slice(0, 50);

        res.json({ 
            success: true, 
            notifications: limitedNotifications
        });

    } catch (error) {
        console.error('Error fetching user notifications:', error);
        res.json({ 
            success: false, 
            message: 'Failed to fetch notifications' 
        });
    }
};

// Mark company notification as read
export const markCompanyNotificationRead = async (req, res) => {
    try {
        const { notificationId } = req.params;
        const companyId = req.company._id;

        console.log('Marking company notification as read:', { notificationId });

        const application = await JobApplication.findOneAndUpdate({
            companyId,
            'notifications._id': notificationId
        }, {
            $set: {
                'notifications.$.isRead': true
            }
        });

        if (!application) {
            return res.json({ 
                success: false, 
                message: 'Notification not found' 
            });
        }

        res.json({ 
            success: true, 
            message: 'Notification marked as read'
        });

    } catch (error) {
        console.error('Error marking company notification as read:', error);
        res.json({ 
            success: false, 
            message: 'Failed to mark notification as read' 
        });
    }
};

// Mark user notification as read
export const markUserNotificationRead = async (req, res) => {
    try {
        const { notificationId } = req.params;
        const userId = req.user._id;

        console.log('Marking user notification as read:', { notificationId });

        const application = await JobApplication.findOneAndUpdate({
            userId,
            'notifications._id': notificationId
        }, {
            $set: {
                'notifications.$.isRead': true
            }
        });

        if (!application) {
            return res.json({ 
                success: false, 
                message: 'Notification not found' 
            });
        }

        res.json({ 
            success: true, 
            message: 'Notification marked as read'
        });

    } catch (error) {
        console.error('Error marking user notification as read:', error);
        res.json({ 
            success: false, 
            message: 'Failed to mark notification as read' 
        });
    }
};

// Mark all company notifications as read
export const markAllCompanyNotificationsRead = async (req, res) => {
    try {
        const companyId = req.company._id;

        console.log('Marking all company notifications as read:', { companyId });

        await JobApplication.updateMany({
            companyId,
            'notifications.recipient': { $in: ['recruiter', 'both'] }
        }, {
            $set: {
                'notifications.$[elem].isRead': true
            }
        }, {
            arrayFilters: [{
                $or: [
                    { 'elem.recipient': 'recruiter' },
                    { 'elem.recipient': 'both' }
                ]
            }]
        });

        res.json({ 
            success: true, 
            message: 'All notifications marked as read'
        });

    } catch (error) {
        console.error('Error marking all company notifications as read:', error);
        res.json({ 
            success: false, 
            message: 'Failed to mark all notifications as read' 
        });
    }
};

// Mark all user notifications as read
export const markAllUserNotificationsRead = async (req, res) => {
    try {
        const userId = req.user._id;

        console.log('Marking all user notifications as read:', { userId });

        await JobApplication.updateMany({
            userId,
            'notifications.recipient': { $in: ['candidate', 'both'] }
        }, {
            $set: {
                'notifications.$[elem].isRead': true
            }
        }, {
            arrayFilters: [{
                $or: [
                    { 'elem.recipient': 'candidate' },
                    { 'elem.recipient': 'both' }
                ]
            }]
        });

        res.json({ 
            success: true, 
            message: 'All notifications marked as read'
        });

    } catch (error) {
        console.error('Error marking all user notifications as read:', error);
        res.json({ 
            success: false, 
            message: 'Failed to mark all notifications as read' 
        });
    }
};