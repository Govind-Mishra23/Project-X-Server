import express from "express";
import {
  createOrGetChatRoom,
  getChatRoomById,
  getUserChatRooms,
  getChatMessages,
  sendMessage,
  markMessagesAsRead,
  getUnreadCount
} from "../controllers/chatController.js";
import { protectUser, protectChat } from "../middleware/authMiddleware.js";
import multer from "multer";
import { v2 as cloudinary } from "cloudinary";

const router = express.Router();

// Configure multer for memory storage (simpler approach)
const storage = multer.memoryStorage();
const upload = multer({ 
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  }
});

// Custom Cloudinary upload function
const uploadToCloudinary = (buffer, originalName) => {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        resource_type: 'auto',
        folder: 'chat-files',
        public_id: `${Date.now()}-${originalName.replace(/\.[^/.]+$/, "")}`
      },
      (error, result) => {
        if (error) {
          reject(error);
        } else {
          resolve(result);
        }
      }
    );
    uploadStream.end(buffer);
  });
};

// Create or get chat room for job application
router.get("/room/:applicationId", protectChat, (req, res, next) => {
  console.log('🛣️ CHAT ROUTE HIT: /room/:applicationId');
  console.log('📋 Route params:', req.params);
  console.log('🔐 User from middleware:', req.user ? 'User authenticated' : 'No user');
  console.log('🔐 Company from middleware:', req.company ? 'Company authenticated' : 'No company');
  console.log('🔐 Auth type:', req.authType);
  next();
}, createOrGetChatRoom);

// Get all chat rooms for user
router.get("/rooms", protectChat, getUserChatRooms);

// Get a specific chat room by ID
router.get("/room-by-id/:roomId", protectChat, getChatRoomById);

// Get messages for a chat room
router.get("/:chatRoomId/messages", protectChat, getChatMessages);

// Send text message
router.post("/message", protectChat, sendMessage);

// Send file message
router.post("/message/file", protectChat, upload.single("file"), async (req, res) => {
  try {
    const { chatRoomId, replyTo } = req.body;
    
    if (!req.file) {
      return res.status(400).json({ success: false, message: "No file uploaded" });
    }

    // Upload to Cloudinary
    const result = await uploadToCloudinary(req.file.buffer, req.file.originalname);

    const messageData = {
      chatRoomId,
      messageType: req.file.mimetype.startsWith('image/') ? 'image' : 'file',
      content: `Shared a ${req.file.mimetype.startsWith('image/') ? 'image' : 'file'}: ${req.file.originalname}`,
      fileUrl: result.secure_url,
      fileName: req.file.originalname,
      fileSize: req.file.size,
      replyTo
    };

    // Use the sendMessage controller with file data
    req.body = messageData;
    await sendMessage(req, res);
  } catch (error) {
    console.error("Error uploading file:", error);
    res.status(500).json({ success: false, message: "Error uploading file" });
  }
});

// Mark messages as read
router.put("/:chatRoomId/read", protectChat, markMessagesAsRead);

// Get unread message count
router.get("/unread-count", protectChat, getUnreadCount);

export default router;