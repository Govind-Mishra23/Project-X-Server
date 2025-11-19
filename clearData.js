import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Job from './models/Job.js';
import Company from './models/Company.js';

dotenv.config();

const clearData = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected to database');
        
        await Job.deleteMany({});
        await Company.deleteMany({});
        console.log('Cleared all jobs and companies from database');
        
        await mongoose.disconnect();
        console.log('Disconnected from database');
    } catch (error) {
        console.error('Error:', error);
    }
};

clearData();
