const mongoose = require('mongoose');

const chatSessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      default: 'New Conversation',
    },
    messages: [
      {
        sender: {
          type: String,
          enum: ['user', 'ai'],
          required: true,
        },
        text: {
          type: String,
          required: true,
        },
        suggestions: [String],
        isEmergency: Boolean,
        source: String,
        createdAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
  },
  {
    timestamps: true,
    optimisticConcurrency: true,
  }
);

module.exports = mongoose.model('ChatSession', chatSessionSchema);
