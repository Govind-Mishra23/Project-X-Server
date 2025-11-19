import ChatRoom from "../models/ChatRoom.js";
import Message from "../models/Message.js";
import JobApplication from "../models/JobApplication.js";
import User from "../models/User.js";
import Company from "../models/Company.js";
import { getIO } from "../utils/socket.js";

// Create or get existing chat room for a job application
export const createOrGetChatRoom = async (req, res) => {
  try {
    console.log('📞 CHAT CONTROLLER CALLED - createOrGetChatRoom');
    console.log('📞 Chat request received for application:', req.params.applicationId);
    console.log('🔐 Auth type:', req.authType);
    console.log('� User ID:', req.user?.id);
    console.log('� Company ID:', req.company?.id);
    console.log('📋 Request params:', req.params);
    
    const { applicationId } = req.params;

    // Find the job application
    console.log('🔍 Looking for job application:', applicationId);
    
    // First try to find the application without populate
    const rawApplication = await JobApplication.findById(applicationId);
    
    if (!rawApplication) {
      console.log('❌ Job application not found in database');
      return res.status(404).json({ success: false, message: "Job application not found" });
    }
    
    console.log('✅ Raw application found:', {
      id: rawApplication._id,
      status: rawApplication.status,
      userId: rawApplication.userId,
      companyId: rawApplication.companyId,
      jobId: rawApplication.jobId
    });
    
    // Now try to populate - this might fail if references are broken
    const application = await JobApplication.findById(applicationId)
      .populate('jobId')
      .populate('userId')
      .populate('companyId');

    if (!application) {
      console.log('❌ Job application populate failed');
      return res.status(404).json({ success: false, message: "Job application populate failed" });
    }
    
    // Check if populates worked
    console.log('🔍 Populate check:', {
      hasJobId: !!application.jobId,
      hasUserId: !!application.userId,
      hasCompanyId: !!application.companyId,
      jobIdType: typeof application.jobId,
      userIdType: typeof application.userId,
      companyIdType: typeof application.companyId
    });

    // Check authorization based on auth type
    let isAuthorized = false;
    let currentUserId = null;
    
    if (req.authType === 'user') {
      // User authentication - check if they are the applicant
      const userId = req.user.id;
      // Use populated userId if available, otherwise use raw userId
      const applicantId = application.userId?._id ? application.userId._id.toString() : application.userId.toString();
      const isApplicant = applicantId === userId;
      isAuthorized = isApplicant;
      currentUserId = userId;
      
      console.log('🔒 User authorization check:', {
        isApplicant,
        userId,
        applicantId,
        hasPopulatedUserId: !!application.userId?._id
      });
    } else if (req.authType === 'company') {
      // Company authentication - check if they are the company for this job
      const companyId = req.company.id;
      // Use populated companyId if available, otherwise use raw companyId
      const applicationCompanyId = application.companyId?._id ? application.companyId._id.toString() : application.companyId.toString();
      const isCompanyOwner = applicationCompanyId === companyId;
      isAuthorized = isCompanyOwner;
      currentUserId = companyId;
      
      console.log('🔒 Company authorization check:', {
        isCompanyOwner,
        companyId,
        applicationCompanyId,
        hasPopulatedCompanyId: !!application.companyId?._id
      });
    }

    if (!isAuthorized) {
      console.log('❌ Not authorized to access this chat');
      return res.status(403).json({ success: false, message: "Not authorized to access this chat" });
    }

    // Check if application status allows chat (for shortlisted, interview scheduled, and offer made applications)
    const allowedChatStatuses = [
      'Shortlisted',
      'Interview Scheduled', 
      'Offer Made'
    ];
    
    if (!allowedChatStatuses.includes(application.status)) {
      console.log('❌ Chat not available for status:', application.status);
      return res.status(400).json({ 
        success: false,
        message: `Chat is only available for applications with status: ${allowedChatStatuses.join(', ')}. Current status: ${application.status}` 
      });
    }

    console.log('✅ Authorization passed, looking for existing chat room...');

    // Find existing chat room or create new one
    let chatRoom = await ChatRoom.findOne({
      jobApplication: applicationId
    }).populate('lastMessage');

    console.log('🔍 Existing chat room found:', !!chatRoom);

    if (!chatRoom) {
      // Determine participants based on auth type
      let participants = [];
      
      if (req.authType === 'user') {
        // User is accessing - need to find the company for this job
        const jobCompanyId = application.jobId.companyId;
        participants = [application.userId._id, jobCompanyId];
        
        console.log('👤 Creating chat room for user access:', {
          userId: application.userId._id,
          companyId: jobCompanyId
        });
      } else if (req.authType === 'company') {
        // Company is accessing - use company and application user
        participants = [application.userId._id, req.company._id];
        
        console.log('🏢 Creating chat room for company access:', {
          userId: application.userId._id,
          companyId: req.company._id
        });
      }

      // Create new chat room
      chatRoom = new ChatRoom({
        participants: participants,
        jobApplication: application._id,
        job: application.jobId._id,
        company: application.jobId.companyId
      });

      await chatRoom.save();
      console.log('✅ Created new chat room:', chatRoom._id);
    }

    // Manually populate participants since they can be from different models
    const populatedParticipants = [];
    for (const participantId of chatRoom.participants) {
      // Try to find as User first
      let participant = await User.findById(participantId).select('name email image');
      if (participant) {
        participant = participant.toObject();
        participant.type = 'user';
        populatedParticipants.push(participant);
      } else {
        // Try to find as Company
        participant = await Company.findById(participantId).select('name email image');
        if (participant) {
          participant = participant.toObject();
          participant.type = 'company';
          populatedParticipants.push(participant);
        }
      }
    }

    // Add the populated participants to the chatRoom object
    const chatRoomObj = chatRoom.toObject();
    chatRoomObj.participants = populatedParticipants;

    console.log('✅ Chat room ready with participants:', populatedParticipants.length);

    res.status(200).json({
      success: true,
      chatRoom: chatRoomObj,
      application: {
        _id: application._id,
        jobTitle: application.jobId.title,
        companyName: application.jobId.companyName,
        status: application.status
      }
    });
  } catch (error) {
    console.error("Error creating/getting chat room:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Get a specific chat room by ID
export const getChatRoomById = async (req, res) => {
  try {
    const { roomId } = req.params;
    const currentUserId = req.authType === 'user' ? req.user.id : req.company.id;

    console.log('🔍 Getting chat room by ID:', roomId);
    console.log('🔐 Auth type:', req.authType);
    console.log('🔐 Current user/company ID:', currentUserId);

    const chatRoom = await ChatRoom.findById(roomId)
      .populate('participants', 'name email role image')
      .populate({
        path: 'lastMessage',
        populate: [
          { path: 'sender' },
          { path: 'receiver' }
        ]
      })
      .populate({
        path: 'jobApplication',
        populate: {
          path: 'jobId',
          select: 'title companyName companyId'
        }
      })
      .populate('company', 'name logo email');

    if (!chatRoom) {
      console.log('❌ Chat room not found');
      return res.status(404).json({ 
        success: false, 
        message: "Chat room not found" 
      });
    }

    // Normalize last message sender data if it exists
    if (chatRoom.lastMessage && chatRoom.lastMessage.sender) {
      const message = chatRoom.lastMessage;
      const senderData = message.sender;
      
      if (message.senderType === 'User') {
        message.sender = {
          _id: senderData._id,
          name: senderData.name,
          image: senderData.image,
          role: senderData.role || 'candidate'
        };
      } else if (message.senderType === 'Company') {
        message.sender = {
          _id: senderData._id,
          name: senderData.name,
          image: senderData.logo,
          role: 'recruiter'
        };
      }
    }

    // Check if user/company is authorized to access this chat room
    let isAuthorized = false;
    
    if (req.authType === 'user') {
      // For users, check if they are a participant
      isAuthorized = chatRoom.participants.some(p => p._id.toString() === currentUserId);
    } else if (req.authType === 'company') {
      // For companies, check if this chat room belongs to their application
      if (chatRoom.jobApplication) {
        const application = await JobApplication.findById(chatRoom.jobApplication._id);
        isAuthorized = application && application.companyId.toString() === currentUserId;
      }
    }
    
    if (!isAuthorized) {
      console.log('❌ Not authorized to access this chat room');
      return res.status(403).json({ 
        success: false, 
        message: "Not authorized to access this chat room" 
      });
    }

    console.log('✅ Chat room found and user authorized');

    res.status(200).json({
      success: true,
      chatRoom,
      application: chatRoom.jobApplication ? {
        _id: chatRoom.jobApplication._id,
        jobTitle: chatRoom.jobApplication.jobId?.title,
        companyName: chatRoom.jobApplication.jobId?.companyName,
        status: chatRoom.jobApplication.status
      } : null
    });
  } catch (error) {
    console.error("Error getting chat room by ID:", error);
    res.status(500).json({ 
      success: false, 
      message: "Server error" 
    });
  }
};

// Get all chat rooms for a user
export const getUserChatRooms = async (req, res) => {
  try {
    let chatRooms;
    
    if (req.authType === 'user') {
      // For users, find rooms where they are participants
      const userId = req.user.id;
      chatRooms = await ChatRoom.find({
        participants: userId,
        isActive: true
      });
    } else if (req.authType === 'company') {
      // For companies, find rooms for their job applications
      const companyId = req.company.id;
      chatRooms = await ChatRoom.find({
        company: companyId,
        isActive: true
      });
    }

    // Populate the chat rooms with necessary data
    chatRooms = await ChatRoom.populate(chatRooms, [
      { path: 'participants', select: 'name email role image' },
      { 
        path: 'lastMessage',
        populate: [
          { path: 'sender' },
          { path: 'receiver' }
        ]
      },
      {
        path: 'jobApplication',
        populate: [
          {
            path: 'jobId',
            select: 'title companyName companyId',
            populate: {
              path: 'companyId',
              select: 'name image'
            }
          }
        ]
      },
      { path: 'company', select: 'name logo email' }
    ]);

    // Process chat rooms to normalize sender data in last messages
    chatRooms = chatRooms.map(room => {
      if (room.lastMessage && room.lastMessage.sender) {
        const message = room.lastMessage;
        const senderData = message.sender;
        
        if (message.senderType === 'User') {
          message.sender = {
            _id: senderData._id,
            name: senderData.name,
            image: senderData.image,
            role: senderData.role || 'candidate'
          };
        } else if (message.senderType === 'Company') {
          message.sender = {
            _id: senderData._id,
            name: senderData.name,
            image: senderData.logo,
            role: 'recruiter'
          };
        }
      }
      return room;
    });

    // Sort by last activity
    chatRooms.sort((a, b) => new Date(b.lastActivity) - new Date(a.lastActivity));

    res.status(200).json({
      success: true,
      chatRooms
    });
  } catch (error) {
    console.error("Error getting chat rooms:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Get messages for a chat room
export const getChatMessages = async (req, res) => {
  try {
    const { chatRoomId } = req.params;
    const { page = 1, limit = 50 } = req.query;
    const currentUserId = req.authType === 'user' ? req.user.id : req.company.id;

    // Check if user/company is authorized to access this chat room
    const chatRoom = await ChatRoom.findById(chatRoomId);
    let isAuthorized = false;
    
    if (req.authType === 'user') {
      isAuthorized = chatRoom && chatRoom.participants.includes(currentUserId);
    } else if (req.authType === 'company') {
      // For companies, check if this is their chat room
      isAuthorized = chatRoom && chatRoom.company && chatRoom.company.toString() === currentUserId;
    }
    
    if (!isAuthorized) {
      return res.status(403).json({ message: "Not authorized to access this chat" });
    }

    const messages = await Message.find({ chatRoom: chatRoomId })
      .populate('sender')
      .populate('receiver')
      .populate('replyTo')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    // Filter out messages without valid sender data and add appropriate fields
    const validMessages = messages.filter(message => {
      if (!message.sender) {
        console.warn('⚠️ Message found without sender data:', {
          messageId: message._id,
          content: message.content?.substring(0, 50),
          createdAt: message.createdAt
        });
        return false;
      }
      return true;
    }).map(message => {
      // Ensure sender has appropriate display fields
      const senderData = message.sender;
      if (message.senderType === 'User') {
        // User data: name, image, role
        message.sender = {
          _id: senderData._id,
          name: senderData.name,
          image: senderData.image,
          role: senderData.role || 'candidate'
        };
      } else if (message.senderType === 'Company') {
        // Company data: name, logo
        message.sender = {
          _id: senderData._id,
          name: senderData.name,
          image: senderData.logo, // Use logo as image for consistency
          role: 'recruiter'
        };
      }
      return message;
    });

    console.log(`📨 Retrieved ${messages.length} messages, ${validMessages.length} valid messages for chat room:`, chatRoomId);

    // Mark messages as delivered for the current user/company
    await Message.updateMany(
      { 
        chatRoom: chatRoomId, 
        receiver: currentUserId, 
        isDelivered: false 
      },
      { 
        isDelivered: true, 
        deliveredAt: new Date() 
      }
    );

    res.status(200).json({
      success: true,
      messages: validMessages.reverse(),
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        hasMore: validMessages.length === parseInt(limit)
      }
    });
  } catch (error) {
    console.error("Error getting messages:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Send a message
export const sendMessage = async (req, res) => {
  try {
    const { chatRoomId, content, messageType = 'text', replyTo, calendarData } = req.body;
    const senderId = req.authType === 'user' ? req.user.id : req.company.id;
    const senderType = req.authType === 'user' ? 'User' : 'Company';

    console.log(`📨 Sending message from ${senderType} ${senderId} to chat room ${chatRoomId}`);

    // Validate chat room and user/company access
    const chatRoom = await ChatRoom.findById(chatRoomId)
      .populate('participants')
      .populate('company');

    if (!chatRoom) {
      return res.status(404).json({ message: "Chat room not found" });
    }

    let isAuthorized = false;
    let receiver = null;
    let receiverType = null;

    if (req.authType === 'user') {
      // User sending to company
      isAuthorized = chatRoom.participants.some(p => p._id.toString() === senderId);
      receiver = chatRoom.company;
      receiverType = 'Company';
    } else if (req.authType === 'company') {
      // Company sending to user
      isAuthorized = chatRoom.company && chatRoom.company._id.toString() === senderId;
      receiver = chatRoom.participants[0]; // First participant is the user (candidate)
      receiverType = 'User';
    }

    if (!isAuthorized) {
      console.log(`❌ Not authorized: ${senderType} ${senderId} trying to access chat room ${chatRoomId}`);
      return res.status(403).json({ message: "Not authorized to send message to this chat" });
    }

    if (!receiver) {
      console.log(`❌ No receiver found for chat room ${chatRoomId}`);
      return res.status(404).json({ message: "Receiver not found" });
    }

    console.log(`📩 Message from ${senderType} ${senderId} to ${receiverType} ${receiver._id}`);

    // Create message
    const message = new Message({
      chatRoom: chatRoomId,
      sender: senderId,
      senderType,
      receiver: receiver._id,
      receiverType,
      content,
      messageType,
      replyTo,
      calendarData,
      isDelivered: true,
      deliveredAt: new Date()
    });

    await message.save();
    
    // Populate sender and receiver with appropriate fields based on type
    await message.populate('sender', senderType === 'User' ? 'name image role' : 'name logo');
    await message.populate('receiver', receiverType === 'User' ? 'name image role' : 'name logo');

    // Normalize sender data for consistent client-side handling
    const normalizedMessage = message.toObject();
    if (senderType === 'User') {
      normalizedMessage.sender = {
        _id: message.sender._id,
        name: message.sender.name,
        image: message.sender.image,
        role: message.sender.role || 'candidate'
      };
    } else if (senderType === 'Company') {
      normalizedMessage.sender = {
        _id: message.sender._id,
        name: message.sender.name,
        image: message.sender.logo,
        role: 'recruiter'
      };
    }

    console.log(`✅ Message saved successfully: ${message._id}`);

    // Update chat room's last message and activity
    chatRoom.lastMessage = message._id;
    chatRoom.lastActivity = new Date();
    await chatRoom.save();

    // Emit message to chat room participants via Socket.IO
    const io = getIO();
    io.to(`chatroom_${chatRoomId}`).emit('newMessage', normalizedMessage);
    io.to(`user_${receiver._id}`).emit('messageNotification', {
      chatRoomId,
      message: normalizedMessage,
      sender: normalizedMessage.sender
    });

    res.status(201).json({
      success: true,
      message: normalizedMessage
    });
  } catch (error) {
    console.error("Error sending message:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Mark messages as read
export const markMessagesAsRead = async (req, res) => {
  try {
    const { chatRoomId } = req.params;
    const currentUserId = req.authType === 'user' ? req.user.id : req.company.id;

    // Validate chat room access
    const chatRoom = await ChatRoom.findById(chatRoomId);
    let isAuthorized = false;
    
    if (req.authType === 'user') {
      isAuthorized = chatRoom && chatRoom.participants.includes(currentUserId);
    } else if (req.authType === 'company') {
      isAuthorized = chatRoom && chatRoom.company && chatRoom.company.toString() === currentUserId;
    }
    
    if (!isAuthorized) {
      return res.status(403).json({ message: "Not authorized" });
    }

    // Mark unread messages as read for both users and companies
    const result = await Message.updateMany(
      { 
        chatRoom: chatRoomId, 
        receiver: currentUserId, 
        isRead: false 
      },
      { 
        isRead: true, 
        readAt: new Date() 
      }
    );

    // Emit read receipt to sender
    const io = getIO();
    io.to(`chatroom_${chatRoomId}`).emit('messagesRead', {
      chatRoomId,
      readBy: currentUserId,
      readAt: new Date()
    });

    res.status(200).json({
      success: true,
      updatedCount: result.modifiedCount
    });
  } catch (error) {
    console.error("Error marking messages as read:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Get unread message count
export const getUnreadCount = async (req, res) => {
  try {
    let unreadCount = 0;
    
    if (req.authType === 'user') {
      const userId = req.user.id;
      unreadCount = await Message.countDocuments({
        receiver: userId,
        isRead: false
      });
    } else if (req.authType === 'company') {
      const companyId = req.company.id;
      unreadCount = await Message.countDocuments({
        receiver: companyId,
        isRead: false
      });
    }

    res.status(200).json({
      success: true,
      unreadCount
    });
  } catch (error) {
    console.error("Error getting unread count:", error);
    res.status(500).json({ message: "Server error" });
  }
};