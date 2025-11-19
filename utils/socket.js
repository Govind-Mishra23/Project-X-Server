import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Company from "../models/Company.js";

let io;

export const initializeSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin: process.env.CLIENT_URL || "http://localhost:5173",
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

  io.on("connection", (socket) => {
    const userName = socket.user.name;
    const userType = socket.userType;
    console.log(`${userType === 'user' ? '👤' : '🏢'} ${userName} connected (${userType})`);

    // Join user/company to their personal room for notifications
    socket.join(`${userType}_${socket.userId}`);

    // Join chat rooms
    socket.on("joinChatRoom", (chatRoomId) => {
      socket.join(`chatroom_${chatRoomId}`);
      console.log(`${userType === 'user' ? '👤' : '🏢'} ${userName} joined chat room ${chatRoomId}`);
    });

    // Leave chat rooms
    socket.on("leaveChatRoom", (chatRoomId) => {
      socket.leave(`chatroom_${chatRoomId}`);
      console.log(`${userType === 'user' ? '👤' : '🏢'} ${userName} left chat room ${chatRoomId}`);
    });

    // Handle typing indicators
    socket.on("typing", ({ chatRoomId, isTyping }) => {
      socket.to(`chatroom_${chatRoomId}`).emit("userTyping", {
        userId: socket.userId,
        userName: userName,
        userType: userType,
        isTyping
      });
    });

    // Handle online status
    socket.on("updateOnlineStatus", (status) => {
      socket.broadcast.emit("userOnlineStatus", {
        userId: socket.userId,
        userType: userType,
        status
      });
    });

    // Handle video call events (keeping existing functionality)
    socket.on("callUser", ({ chatRoomId, signalData, to }) => {
      io.to(`user_${to}`).emit("callUser", {
        signal: signalData,
        from: socket.userId,
        name: userName,
        chatRoomId
      });
    });

    socket.on("answerCall", ({ signal, to }) => {
      io.to(`user_${to}`).emit("callAccepted", {
        signal,
        from: socket.userId
      });
    });

    socket.on("rejectCall", ({ to }) => {
      io.to(`user_${to}`).emit("callRejected", {
        from: socket.userId
      });
    });

    socket.on("endCall", ({ to }) => {
      io.to(`user_${to}`).emit("callEnded", {
        from: socket.userId
      });
    });

    // Handle disconnection
    socket.on("disconnect", () => {
      console.log(`${userType === 'user' ? '👤' : '🏢'} ${userName} disconnected`);
      socket.broadcast.emit("userOnlineStatus", {
        userId: socket.userId,
        userType: userType,
        status: "offline"
      });
    });
  });

  return io;
};

export const getIO = () => {
  if (!io) {
    throw new Error("Socket.io not initialized!");
  }
  return io;
};