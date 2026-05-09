const mongoose = require('mongoose');

const deviceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Device name is required'],
      trim: true,
    },
    gatewayUrl: {
      type: String,
      required: [true, 'Gateway URL is required'],
      trim: true,
    },
    username: {
      type: String,
      default: '',
      trim: true,
    },
    password: {
      type: String,
      default: '',
    },
    dailyLimit: {
      type: Number,
      default: 100,
      min: [1, 'Daily limit must be at least 1'],
    },
    usedToday: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
    },
    lastUsed: {
      type: Date,
      default: null,
    },
    totalSent: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

// Virtual: remaining capacity for today
deviceSchema.virtual('remainingToday').get(function () {
  return Math.max(0, this.dailyLimit - this.usedToday);
});

deviceSchema.set('toJSON', { virtuals: true });

module.exports = mongoose.model('Device', deviceSchema);
