import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Company from "../models/Company.js";

let io;

export const initializeSocket = (server) => {
  // Parse CLIENT_URL in case it contains multiple comma-separated URLs
  const clientUrls = process.env.CLIENT_URL 
    ? process.env.CLIENT_URL.split(',').map(url => url.trim())
    : [];

  const allowedOrigins = [
    ...clientUrls,
    "https://next-hire-peach.vercel.app",
    "https://next-hire-peach.vercel.app/",
    "http://localhost:5173",
    "http://localhost:5174"
  ].filter(Boolean);

  console.log('Socket.IO Allowed Origins:', allowedOrigins);

  io = new Server(server, {
    cors: {
      origin: allowedOrigins,
      methods: ["GET", "POST"],
      credentials: true
    }
  });

  // Socket authentication middleware - supports both users and companies
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      
      if (!token) {
        return next(new Error("Authentication error: No token provided"));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      
      // Try to find user first
      const user = await User.findById(decoded.id).select("-password");
      if (user) {
        socket.userId = user._id.toString();
        socket.user = user;
        socket.userType = 'user';
        console.log(`👤 User authenticated: ${user.name} (${user._id})`);
        return next();
      }
      
      // If not found as user, try to find as company
      const company = await Company.findById(decoded.id).select("-password");
      if (company) {
        socket.userId = company._id.toString();
        socket.user = company;
        socket.userType = 'company';
        console.log(`🏢 Company authenticated: ${company.name} (${company._id})`);
        return next();
      }
      
      // If neither user nor company found
      return next(new Error("Authentication error: User/Company not found"));
      
    } catch (error) {
      console.error("Socket authentication error:", error.message);
      next(new Error("Authentication error: " + error.message));
    }
  });

  io.on("connection", async (socket) => {
    const userName = socket.user.name;
    const userType = socket.userType;
    console.log(`${userType === 'user' ? '👤' : '🏢'} ${userName} connected (${userType})`);

    // Join user/company to their personal room for notifications
    const userRoom = userType === 'user' ? `user_${socket.userId}` : `company_${socket.userId}`;
    socket.join(userRoom);
    socket.userRoom = userRoom; // Store for easy access

    // Update user online status in database
    if (userType === 'user') {
      await User.findByIdAndUpdate(socket.userId, {
        isOnline: true,
        socketId: socket.id
      });
    } else if (userType === 'company') {
      await Company.findByIdAndUpdate(socket.userId, {
        isOnline: true,
        socketId: socket.id
      });
    }

    // Notify others that user is online
    socket.broadcast.emit("user_online", {
      userId: socket.userId,
      userType: userType
    });

    // Handle online status
    socket.on("updateOnlineStatus", (status) => {
      socket.broadcast.emit("userOnlineStatus", {
        userId: socket.userId,
        userType: userType,
        status
      });
    });

    // ========== CHAT EVENTS ==========

    // Join a chat room for a specific application
    socket.on("join_chat", ({ applicationId }) => {
      socket.join(`chat_${applicationId}`);
      console.log(`${userName} joined chat for application ${applicationId}`);
    });

    // Leave a chat room
    socket.on("leave_chat", ({ applicationId }) => {
      socket.leave(`chat_${applicationId}`);
      console.log(`${userName} left chat for application ${applicationId}`);
    });

    // Send a message
    socket.on("send_message", async (messageData) => {
      try {
        const { applicationId, receiver, message: messageContent } = messageData;
        
        // Emit to the application chat room
        io.to(`chat_${applicationId}`).emit("new_message", {
          ...messageData,
          deliveryStatus: 'sent',
          timestamp: new Date()
        });

        // Emit delivery confirmation to sender
        socket.emit("message_sent", {
          tempId: messageData.tempId,
          messageId: messageData._id,
          deliveryStatus: 'sent'
        });

        // Check if receiver is online and emit delivered status
        const receiverSocket = await findSocketByUserId(receiver);
        if (receiverSocket) {
          io.to(receiverSocket).emit("message_delivered", {
            messageId: messageData._id,
            applicationId
          });
        }
      } catch (error) {
        console.error("Error sending message:", error);
        socket.emit("message_error", { error: error.message });
      }
    });

    // Message delivered confirmation
    socket.on("message_delivered", ({ messageId, applicationId }) => {
      // Notify sender that message was delivered
      io.to(`chat_${applicationId}`).emit("message_status_update", {
        messageId,
        deliveryStatus: 'delivered',
        deliveredAt: new Date()
      });
    });

    // Message read confirmation
    socket.on("message_read", ({ messageId, applicationId }) => {
      // Notify sender that message was read
      io.to(`chat_${applicationId}`).emit("message_status_update", {
        messageId,
        deliveryStatus: 'read',
        readAt: new Date()
      });
    });

    // Mark all messages as read
    socket.on("mark_all_read", ({ applicationId, readBy }) => {
      io.to(`chat_${applicationId}`).emit("all_messages_read", {
        readBy,
        applicationId,
        readAt: new Date()
      });
    });

    // Typing indicator
    socket.on("typing", ({ applicationId, isTyping, userName }) => {
      socket.to(`chat_${applicationId}`).emit("user_typing", {
        userId: socket.userId,
        userName: userName || socket.user.name,
        isTyping,
        applicationId
      });
    });

    // Handle notification read event
    socket.on("notification_read", ({ notificationId }) => {
      // Just acknowledge - the HTTP request already updated the DB
      socket.emit("notification_read_ack", { notificationId });
    });

    // Handle disconnection
    socket.on("disconnect", async () => {
      console.log(`${userType === 'user' ? '👤' : '🏢'} ${userName} disconnected`);
      
      // Update user offline status in database
      const lastSeenTime = new Date();
      if (userType === 'user') {
        await User.findByIdAndUpdate(socket.userId, {
          isOnline: false,
          lastSeen: lastSeenTime,
          socketId: null
        });
      } else if (userType === 'company') {
        await Company.findByIdAndUpdate(socket.userId, {
          isOnline: false,
          lastSeen: lastSeenTime,
          socketId: null
        });
      }

      // Notify others that user is offline
      socket.broadcast.emit("user_offline", {
        userId: socket.userId,
        userType: userType,
        lastSeen: lastSeenTime
      });
    });
  });

  return io;
};

// Helper function to find socket ID by user ID
const findSocketByUserId = async (userId) => {
  const userSockets = await io.fetchSockets();
  const socket = userSockets.find(s => s.userId === userId.toString());
  return socket ? socket.id : null;
};

// Emit notification to a specific user or company
export const emitNotification = (recipientType, recipientId, notification) => {
  if (!io) return;
  const room = recipientType === 'user' ? `user_${recipientId}` : `company_${recipientId}`;
  io.to(room).emit("new_notification", notification);
};

export const getIO = () => {
  if (!io) {
    throw new Error("Socket.io not initialized!");
  }
  return io;
};