import express from 'express';
import {
  checkChatAccess,
  sendMessage,
  getMessages,
  markAsRead,
  getLastSeen,
  getUnreadCount,
  getConversations
} from '../controllers/chatController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

// All routes require authentication
router.use(protect);

// Check if user has access to chat for specific application
router.get('/access/:applicationId', checkChatAccess);

// Get all conversations for logged-in user
router.get('/conversations', getConversations);

// Send a message
router.post('/send', sendMessage);

// Get messages for an application (with pagination)
router.get('/messages/:applicationId', getMessages);

// Mark messages as read
router.put('/read/:applicationId', markAsRead);

// Get unread count - two separate routes instead of optional parameter
router.get('/unread', getUnreadCount);
router.get('/unread/:applicationId', getUnreadCount);

// Get last seen of a user
router.get('/last-seen/:userId', getLastSeen);

export default router;
