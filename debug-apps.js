import mongoose from 'mongoose';
import dotenv from 'dotenv';
import JobApplication from './models/JobApplication.js';
import Job from './models/Job.js';
import User from './models/User.js';

dotenv.config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  console.log('✅ Connected to DB');
  
  try {
    // Check applications
    const apps = await JobApplication.find().populate('jobId').populate('userId').limit(5);
    console.log(`📋 Applications found: ${apps.length}`);
    
    apps.forEach(app => {
      console.log('---');
      console.log('🆔 App ID:', app._id);
      console.log('📊 Status:', app.status);
      console.log('💼 Job:', app.jobId?.title || 'MISSING JOB');
      console.log('👤 User:', app.userId?.name || 'MISSING USER');
      console.log('📅 Applied:', app.appliedAt || app.createdAt);
    });

    // Check specific ID from error
    const specificId = '68d76d0'; // From the error log
    console.log('\n🔍 Searching for applications with partial ID:', specificId);
    
    const matchingApps = await JobApplication.find({
      _id: { $regex: specificId, $options: 'i' }
    }).populate('jobId').populate('userId');
    
    console.log(`🎯 Matching applications: ${matchingApps.length}`);
    matchingApps.forEach(app => {
      console.log('✅ Found App:', app._id, 'Status:', app.status);
    });

    // Check if there are any Shortlisted applications
    const shortlistedApps = await JobApplication.find({ 
      status: { $in: ['Shortlisted', 'Interview Scheduled', 'Offer Made'] }
    }).populate('jobId').populate('userId');
    
    console.log(`\n🎯 Shortlisted/Interview/Offer applications: ${shortlistedApps.length}`);
    shortlistedApps.forEach(app => {
      console.log('📝', app._id, '-', app.status, '-', app.jobId?.title || 'No Job');
    });

  } catch (error) {
    console.error('❌ Query Error:', error.message);
  }
  
  process.exit(0);
}).catch(err => {
  console.error('❌ DB Connection Error:', err.message);
  process.exit(1);
});