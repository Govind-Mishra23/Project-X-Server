import mongoose from 'mongoose';
import JobApplication from './models/JobApplication.js';
import User from './models/User.js';
import dotenv from 'dotenv';

dotenv.config();

const updateApplicationData = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected to MongoDB');

        // Find all applications without validation
        const applications = await JobApplication.find().populate('userId').lean();
        console.log(`Found ${applications.length} applications`);

        let updated = 0;
        for (const app of applications) {
            if (!app.userId) {
                console.log(`Skipping application ${app._id} - no user found`);
                continue;
            }

            const user = app.userId;
            
            // Build the update object
            const updateData = {};
            
            // Add profile image and resume
            updateData['applicationDetails.profileImage'] = user.image || '';
            updateData['applicationDetails.resumeUrl'] = user.resume || '';
            
            // Ensure personal info is present
            if (!app.applicationDetails?.personalInfo?.fullName) {
                updateData['applicationDetails.personalInfo.fullName'] = user.name || 'Unknown';
                updateData['applicationDetails.personalInfo.email'] = user.email || 'noemail@example.com';
                updateData['applicationDetails.personalInfo.phone'] = user.phone || 'N/A';
                updateData['applicationDetails.personalInfo.location'] = user.location || '';
            }
            
            // Ensure professional info
            if (!app.applicationDetails?.professionalInfo) {
                updateData['applicationDetails.professionalInfo.experience'] = user.experience || 'Not specified';
                updateData['applicationDetails.professionalInfo.currentJobTitle'] = user.currentJobTitle || 'Not specified';
                updateData['applicationDetails.professionalInfo.currentCompany'] = user.currentCompany || 'Not specified';
                updateData['applicationDetails.professionalInfo.expectedSalary'] = user.expectedSalary || '';
                updateData['applicationDetails.professionalInfo.noticePeriod'] = user.noticePeriod || '';
            }
            
            // Ensure qualifications
            if (!app.applicationDetails?.qualifications) {
                updateData['applicationDetails.qualifications.keySkills'] = user.keySkills || [];
                updateData['applicationDetails.qualifications.education'] = user.education || 'Not specified';
                updateData['applicationDetails.qualifications.certifications'] = user.certifications || '';
            }
            
            // Ensure links
            if (!app.applicationDetails?.links) {
                updateData['applicationDetails.links.linkedinUrl'] = user.linkedinUrl || '';
                updateData['applicationDetails.links.githubUrl'] = user.githubUrl || '';
                updateData['applicationDetails.links.portfolioUrl'] = user.portfolioUrl || '';
            }

            if (!app.applicationDetails?.availability) {
                updateData['applicationDetails.availability'] = user.availability || 'immediate';
            }
            
            // Use updateOne to bypass validation
            await JobApplication.updateOne(
                { _id: app._id },
                { $set: updateData }
            );
            
            updated++;
            
            console.log(`✓ Updated application ${app._id} for ${user.name}`);
            console.log(`  - Profile Image: ${updateData['applicationDetails.profileImage'] ? 'Added' : 'Not available'}`);
            console.log(`  - Resume: ${updateData['applicationDetails.resumeUrl'] ? 'Added' : 'Not available'}`);
        }

        console.log(`\n✓ Update complete! Updated ${updated} applications`);
        process.exit(0);
    } catch (error) {
        console.error('Error updating applications:', error);
        process.exit(1);
    }
};

updateApplicationData();
