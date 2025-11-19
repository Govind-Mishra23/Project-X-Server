import mongoose from "mongoose";

const messageSchema = new mongoose.Schema({
  chatRoom: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ChatRoom',
    required: true
  },
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    refPath: 'senderType'
  },
  senderType: {
    type: String,
    required: true,
    enum: ['User', 'Company']
  },
  receiver: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    refPath: 'receiverType'
  },
  receiverType: {
    type: String,
    required: true,
    enum: ['User', 'Company']
  },
  messageType: {
    type: String,
    enum: ['text', 'file', 'image', 'calendar_invite', 'system'],
    default: 'text'
  },
  content: {
    type: String,
    required: function() {
      return this.messageType === 'text' || this.messageType === 'system';
    }
  },
  fileUrl: {
    type: String,
    required: function() {
      return this.messageType === 'file' || this.messageType === 'image';
    }
  },
  fileName: {
    type: String,
    required: function() {
      return this.messageType === 'file';
    }
  },
  fileSize: {
    type: Number,
    required: function() {
      return this.messageType === 'file' || this.messageType === 'image';
    }
  },
  calendarData: {
    title: String,
    description: String,
    startTime: Date,
    endTime: Date,
    meetingLink: String
  },
  isRead: {
    type: Boolean,
    default: false
  },
  readAt: {
    type: Date
  },
  isDelivered: {
    type: Boolean,
    default: false
  },
  deliveredAt: {
    type: Date
  },
  isEdited: {
    type: Boolean,
    default: false
  },
  editedAt: {
    type: Date
  },
  replyTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message'
  }
}, {
  timestamps: true
});

// Index for efficient queries
messageSchema.index({ chatRoom: 1, createdAt: -1 });
messageSchema.index({ sender: 1 });
messageSchema.index({ receiver: 1 });
messageSchema.index({ isRead: 1 });

const Message = mongoose.model("Message", messageSchema);
export default Message;