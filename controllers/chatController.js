import Message from '../models/Message.js';
import JobApplication from '../models/JobApplication.js';
import User from '../models/User.js';

// Check if chat access is allowed for an application
export const checkChatAccess = async (req, res) => {
  try {
    const { applicationId } = req.params;
    const userId = req.user._id;

    const application = await JobApplication.findById(applicationId)
      .populate('userId', 'name email image')
      .populate('companyId', 'name email image');

    if (!application) {
      return res.status(404).json({ success: false, message: 'Application not found' });
    }

    // Check if user is the candidate or the recruiter
    const isCandidateOwner = application.userId._id.toString() === userId.toString();
    const isRecruiterOwner = req.user.role === 'recruiter' && 
                             application.companyId._id.toString() === req.user.companyId?.toString();

    if (!isCandidateOwner && !isRecruiterOwner) {
      return res.status(403).json({ success: false, message: 'Unauthorized access' });
    }

    // Check if application status allows chat (must be at least "Shortlisted")
    const allowedStatuses = ['Shortlisted', 'Interview Scheduled', 'Offer Made'];
    
    if (!allowedStatuses.includes(application.status)) {
      return res.status(403).json({ 
        success: false, 
        message: 'Chat is only available for shortlisted candidates or beyond',
        currentStatus: application.status
      });
    }

    // Determine the other participant
    const otherParticipant = isCandidateOwner ? 
      { 
        _id: application.companyId._id, 
        name: application.companyId.name, 
        email: application.companyId.email,
        image: application.companyId.image,
        type: 'recruiter' 
      } :
      { 
        _id: application.userId._id, 
        name: application.userId.name,
        email: application.userId.email,
        image: application.userId.image,
        type: 'candidate' 
      };

    res.json({ 
      success: true, 
      hasAccess: true,
      application: {
        _id: application._id,
        status: application.status
      },
      participant: otherParticipant
    });
  } catch (error) {
    console.error('Check chat access error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Send a message
export const sendMessage = async (req, res) => {
  try {
    const { receiverId, applicationId, message } = req.body;
    const senderId = req.user._id;

    if (!receiverId || !applicationId || !message) {
      return res.status(400).json({ 
        success: false, 
        message: 'Receiver, application ID, and message are required' 
      });
    }

    // Verify application exists and check access
    const application = await JobApplication.findById(applicationId);
    if (!application) {
      return res.status(404).json({ success: false, message: 'Application not found' });
    }

    // Check access permissions
    const allowedStatuses = ['Shortlisted', 'Interview Scheduled', 'Offer Made'];
    if (!allowedStatuses.includes(application.status)) {
      return res.status(403).json({ 
        success: false, 
        message: 'Chat not allowed for this application status' 
      });
    }

    // Create new message
    const newMessage = new Message({
      sender: senderId,
      receiver: receiverId,
      application: applicationId,
      message: message.trim()
    });

    await newMessage.save();

    // Populate sender and receiver information
    await newMessage.populate('sender', '_id name email image');
    await newMessage.populate('receiver', '_id name email image');

    res.status(201).json({ 
      success: true, 
      message: 'Message sent successfully',
      data: newMessage
    });
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Get messages for an application with pagination
export const getMessages = async (req, res) => {
  try {
    const { applicationId } = req.params;
    const { page = 1, limit = 50 } = req.query;
    const userId = req.user._id;

    // Verify application and access
    const application = await JobApplication.findById(applicationId);
    if (!application) {
      return res.status(404).json({ success: false, message: 'Application not found' });
    }

    // Check if user has access to this conversation
    const isCandidateOwner = application.userId.toString() === userId.toString();
    const isRecruiterOwner = req.user.role === 'recruiter' && 
                             application.companyId.toString() === req.user.companyId?.toString();

    if (!isCandidateOwner && !isRecruiterOwner) {
      return res.status(403).json({ success: false, message: 'Unauthorized access' });
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Get messages with pagination
    const messages = await Message.find({ application: applicationId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .populate('sender', '_id name email image')
      .populate('receiver', '_id name email image');

    // Get total count for pagination
    const totalMessages = await Message.countDocuments({ application: applicationId });

    // Mark unread messages as delivered if the receiver is requesting
    await Message.updateMany(
      { 
        application: applicationId,
        receiver: userId,
        deliveryStatus: 'sent'
      },
      { 
        deliveryStatus: 'delivered',
        deliveredAt: new Date()
      }
    );

    res.json({ 
      success: true, 
      data: messages.reverse(), // Reverse to show oldest first
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(totalMessages / parseInt(limit)),
        totalMessages,
        hasMore: skip + messages.length < totalMessages
      }
    });
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Mark messages as read
export const markAsRead = async (req, res) => {
  try {
    const { applicationId } = req.params;
    const userId = req.user._id;

    // Update all unread messages where the user is the receiver
    const result = await Message.updateMany(
      { 
        application: applicationId,
        receiver: userId,
        deliveryStatus: { $in: ['sent', 'delivered'] }
      },
      { 
        deliveryStatus: 'read',
        readAt: new Date()
      }
    );

    res.json({ 
      success: true, 
      message: 'Messages marked as read',
      updatedCount: result.modifiedCount
    });
  } catch (error) {
    console.error('Mark as read error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Get last seen of a user
export const getLastSeen = async (req, res) => {
  try {
    const { userId } = req.params;

    const user = await User.findById(userId).select('lastSeen isOnline');
    
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.json({ 
      success: true, 
      data: {
        userId: user._id,
        lastSeen: user.lastSeen,
        isOnline: user.isOnline
      }
    });
  } catch (error) {
    console.error('Get last seen error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Get unread message count
export const getUnreadCount = async (req, res) => {
  try {
    const userId = req.user._id;
    const { applicationId } = req.params;

    const query = {
      receiver: userId,
      deliveryStatus: { $in: ['sent', 'delivered'] }
    };

    if (applicationId) {
      query.application = applicationId;
    }

    const unreadCount = await Message.countDocuments(query);

    res.json({ 
      success: true, 
      unreadCount 
    });
  } catch (error) {
    console.error('Get unread count error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Get all conversations for a user
export const getConversations = async (req, res) => {
  try {
    const userId = req.user._id;

    // Get all applications where chat is enabled
    const applications = await JobApplication.find({
      $or: [
        { userId: userId },
        { companyId: req.user.companyId }
      ],
      status: { $in: ['Shortlisted', 'Interview Scheduled', 'Offer Made'] }
    })
    .populate('userId', 'name email image isOnline lastSeen')
    .populate('companyId', 'name email image')
    .populate('jobId', 'title');

    // Get last message for each application
    const conversationsPromises = applications.map(async (app) => {
      const lastMessage = await Message.findOne({ application: app._id })
        .sort({ createdAt: -1 })
        .populate('sender', 'name');

      const unreadCount = await Message.countDocuments({
        application: app._id,
        receiver: userId,
        deliveryStatus: { $in: ['sent', 'delivered'] }
      });

      const otherParticipant = app.userId._id.toString() === userId.toString() ?
        { 
          _id: app.companyId._id, 
          name: app.companyId.name, 
          email: app.companyId.email,
          image: app.companyId.image,
          type: 'recruiter' 
        } :
        { 
          _id: app.userId._id, 
          name: app.userId.name, 
          email: app.userId.email,
          image: app.userId.image, 
          type: 'candidate', 
          isOnline: app.userId.isOnline, 
          lastSeen: app.userId.lastSeen 
        };

      return {
        application: {
          _id: app._id,
          status: app.status,
          job: app.jobId
        },
        participant: otherParticipant,
        lastMessage: lastMessage ? {
          message: lastMessage.message,
          createdAt: lastMessage.createdAt,
          sender: lastMessage.sender
        } : null,
        unreadCount
      };
    });

    const conversations = await Promise.all(conversationsPromises);

    // Sort by last message time
    conversations.sort((a, b) => {
      const timeA = a.lastMessage?.createdAt || new Date(0);
      const timeB = b.lastMessage?.createdAt || new Date(0);
      return new Date(timeB) - new Date(timeA);
    });

    res.json({ 
      success: true, 
      data: conversations
    });
  } catch (error) {
    console.error('Get conversations error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
