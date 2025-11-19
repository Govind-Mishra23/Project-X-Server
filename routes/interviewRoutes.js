import express from 'express';
import {
    scheduleInterview,
    updateInterview,
    getCompanyInterviews,
    addRecruiterNote,
    getApplicationDetails,
    bulkUpdateApplications,
    getCompanyNotifications,
    getUserNotifications,
    markCompanyNotificationRead,
    markUserNotificationRead,
    markAllCompanyNotificationsRead,
    markAllUserNotificationsRead
} from '../controllers/interviewController.js';
import { protectCompany, protectUser } from '../middleware/authMiddleware.js';

const router = express.Router();

console.log('Interview routes module loaded');

// Interview scheduling and management (company protected)
router.post('/applications/:applicationId/interviews', protectCompany, scheduleInterview);
router.put('/applications/:applicationId/interviews/:interviewId', protectCompany, updateInterview);
router.get('/interviews', protectCompany, getCompanyInterviews);

// Application management (company protected)
router.get('/applications/:applicationId/details', protectCompany, getApplicationDetails);
router.post('/applications/:applicationId/notes', protectCompany, addRecruiterNote);
router.put('/applications/bulk', protectCompany, bulkUpdateApplications);

// Company notification endpoints
router.get('/notifications/company', protectCompany, getCompanyNotifications);
router.put('/notifications/company/:notificationId/read', protectCompany, markCompanyNotificationRead);
router.put('/notifications/company/mark-all-read', protectCompany, markAllCompanyNotificationsRead);

// User notification endpoints
router.get('/notifications/user', protectUser, getUserNotifications);
router.put('/notifications/user/:notificationId/read', protectUser, markUserNotificationRead);
router.put('/notifications/user/mark-all-read', protectUser, markAllUserNotificationsRead);

export default router;