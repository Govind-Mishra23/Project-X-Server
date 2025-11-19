import express from 'express'
import { getJobById, getJobs, createJob, getCompanyApplications, updateApplicationStatus, getCompanyJobs, toggleJobVisibility, deleteJob, debugJobs } from '../controllers/jobController.js';
import { protectCompany } from '../middleware/authMiddleware.js';

const router = express.Router()

console.log('Job routes module loaded');

// Route to get all jobs data
router.get('/', getJobs)

// Debug route to check all jobs in database
router.get('/debug/all', debugJobs)

// Route to create a new job (protected - requires company authentication)
router.post('/', protectCompany, createJob)

// Specific routes MUST come before parameterized routes
// Route to get company's jobs with application counts (protected)
router.get('/company', protectCompany, getCompanyJobs)

// Route to get applications for company's jobs (protected)
router.get('/applications/company', protectCompany, (req, res) => {
  console.log('Company applications route hit!');
  getCompanyApplications(req, res);
})

// Route to update application status (protected)
router.put('/applications/:applicationId/status', protectCompany, (req, res) => {
  console.log('Update application status route hit!');
  updateApplicationStatus(req, res);
})

// Route to toggle job visibility (protected)
router.put('/:jobId/visibility', protectCompany, (req, res) => {
  console.log('Toggle job visibility route hit!');
  toggleJobVisibility(req, res);
})

// Route to delete a job (protected)
router.delete('/:id', protectCompany, (req, res) => {
  console.log('Delete job route hit!');
  deleteJob(req, res);
})

// IMPORTANT: This parameterized route MUST be last to avoid conflicts
// Route to get a single job by ID - must come after all specific routes
router.get('/:id', getJobById)

export default router;