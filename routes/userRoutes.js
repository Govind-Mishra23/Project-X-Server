import express from 'express'
import { registerUser, loginUser, getUserData, updateUserProfile, applyForJob, getUserJobApplications, updateUserResume, updateUserProfilePicture } from '../controllers/userController.js'
import { protectUser } from '../middleware/authMiddleware.js'
import upload from '../config/multer.js'

const router = express.Router()

// Auth routes
router.post('/register', registerUser)
router.post('/login', loginUser)

// Protected routes
router.get('/user', protectUser, getUserData)
router.put('/user', protectUser, updateUserProfile)
router.post('/apply', protectUser, applyForJob)
router.get('/applications', protectUser, getUserJobApplications)
router.post('/update-resume', protectUser, upload.single('resume'), updateUserResume)
router.post('/update-profile-picture', protectUser, upload.single('profilePicture'), updateUserProfilePicture)

export default router;