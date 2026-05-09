const Device = require('../models/Device');
const logger = require('./logger');

// Round-robin cursor (in-memory for simplicity; persisted via lastUsed field)
async function selectDevice() {
  const devices = await Device.find({
    status: 'active',
    $expr: { $lt: ['$usedToday', '$dailyLimit'] },
  }).sort({ lastUsed: 1, usedToday: 1 }); // least-recently-used + least-used

  if (!devices.length) {
    throw new Error('No available devices. All devices are inactive or have reached their daily limit.');
  }

  // Pick the device that was least-recently used (oldest lastUsed date wins)
  const selected = devices[0];
  logger.debug(`Selected device: ${selected.name} (${selected.usedToday}/${selected.dailyLimit} used today)`);
  return selected;
}

async function incrementDeviceUsage(deviceId) {
  await Device.findByIdAndUpdate(deviceId, {
    $inc: { usedToday: 1, totalSent: 1 },
    lastUsed: new Date(),
  });
}

module.exports = { selectDevice, incrementDeviceUsage };
