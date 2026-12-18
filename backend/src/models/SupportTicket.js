const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  topic: { type: String, enum: ['Account', 'Appointments', 'Reports', 'Technical', 'Feedback'], required: true },
  subject: { type: String, required: true, trim: true, maxlength: 100 },
  message: { type: String, required: true, trim: true, maxlength: 1500 },
  status: { type: String, enum: ['open', 'resolved'], default: 'open' },
  reply: { type: String, trim: true, maxlength: 1500 },
  answeredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

schema.index({ owner: 1, updatedAt: -1 });
schema.index({ status: 1, updatedAt: -1 });
module.exports = mongoose.model('SupportTicket', schema);
