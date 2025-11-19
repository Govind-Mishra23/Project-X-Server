import express from 'express';
import JobApplication from '../models/JobApplication.js';
import User from '../models/User.js';
import Company from '../models/Company.js';
import Job from '../models/Job.js';

const router = express.Router();

// Debug endpoint to find application by ID
router.post('/find-application', async (req, res) => {
  try {
    const { applicationId } = req.body;
    
    console.log('🔍 DEBUG: Looking for application:', applicationId);
    
    // Try to find the application
    const application = await JobApplication.findById(applicationId)
      .populate('userId')
      .populate('jobId')
      .populate('companyId');
    
    if (application) {
      console.log('✅ DEBUG: Application found');
      return res.json({
        success: true,
        message: 'Application found',
        application: {
          _id: application._id,
          userId: application.userId?._id,
          userName: application.userId?.name,
          jobId: application.jobId?._id,
          jobTitle: application.jobId?.title,
          companyId: application.companyId?._id,
          companyName: application.companyId?.name,
          status: application.status,
          appliedAt: application.appliedAt
        }
      });
    } else {
      console.log('❌ DEBUG: Application not found');
      return res.json({
        success: false,
        message: 'Application not found',
        applicationId
      });
    }
  } catch (error) {
    console.error('🚨 DEBUG: Error finding application:', error);
    res.status(500).json({
      success: false,
      message: 'Error finding application',
      error: error.message
    });
  }
});

// Debug endpoint to list all applications for a user
router.post('/user-applications', async (req, res) => {
  try {
    const { userId } = req.body;
    
    console.log('🔍 DEBUG: Looking for applications for user:', userId);
    
    const applications = await JobApplication.find({ userId })
      .populate('jobId')
      .populate('companyId');
    
    console.log(`✅ DEBUG: Found ${applications.length} applications for user`);
    
    const applicationList = applications.map(app => ({
      _id: app._id,
      jobTitle: app.jobId?.title || 'Unknown Job',
      companyName: app.companyId?.name || 'Unknown Company',
      status: app.status,
      appliedAt: app.appliedAt,
      chatEligible: ['Shortlisted', 'Interview Scheduled', 'Offer Made'].includes(app.status)
    }));
    
    res.json({
      success: true,
      userId,
      count: applications.length,
      applications: applicationList
    });
  } catch (error) {
    console.error('🚨 DEBUG: Error finding user applications:', error);
    res.status(500).json({
      success: false,
      message: 'Error finding user applications',
      error: error.message
    });
  }
});

// Debug endpoint to check user info
router.post('/user-info', async (req, res) => {
  try {
    const { userId } = req.body;
    
    const user = await User.findById(userId);
    
    if (user) {
      res.json({
        success: true,
        user: {
          _id: user._id,
          name: user.name,
          email: user.email
        }
      });
    } else {
      res.json({
        success: false,
        message: 'User not found',
        userId
      });
    }
  } catch (error) {
    console.error('🚨 DEBUG: Error finding user:', error);
    res.status(500).json({
      success: false,
      message: 'Error finding user',
      error: error.message
    });
  }
});

export default router;