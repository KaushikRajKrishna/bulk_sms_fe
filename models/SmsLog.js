const mongoose = require('mongoose');

const smsLogSchema = new mongoose.Schema(
  {
    number: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
    },
    deviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Device',
      default: null,
    },
    deviceName: {
      type: String,
      default: 'Unknown',
    },
    status: {
      type: String,
      enum: ['queued', 'sent', 'failed'],
      default: 'queued',
    },
    errorMessage: {
      type: String,
      default: null,
    },
    lockedAt: {
      type: Date,
      default: null,
    },
    retries: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

smsLogSchema.index({ status: 1, lockedAt: 1, createdAt: 1 }); // worker claim query
smsLogSchema.index({ createdAt: -1 });
smsLogSchema.index({ deviceId: 1 });

module.exports = mongoose.model('SmsLog', smsLogSchema);
