require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');
const axios = require('axios');
const SmsLog = require('../models/SmsLog');
const { selectDevice, incrementDeviceUsage } = require('../utils/deviceSelector');
const logger = require('../utils/logger');

const POLL_INTERVAL_MS = 3000;   // how often to check for new jobs
const LOCK_TIMEOUT_MS  = 120000; // reclaim stuck jobs after 2 min

let running = true;

mongoose
  .connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/sms_gateway')
  .then(() => {
    logger.info('Worker: MongoDB connected');
    pollLoop();
  })
  .catch((err) => {
    logger.error('Worker: MongoDB connection failed:', err.message);
    process.exit(1);
  });

async function claimNextJob() {
  // Atomically grab one unclaimed (or lock-expired) queued job
  return SmsLog.findOneAndUpdate(
    {
      status: 'queued',
      $or: [
        { lockedAt: null },
        { lockedAt: { $lt: new Date(Date.now() - LOCK_TIMEOUT_MS) } },
      ],
    },
    { $set: { lockedAt: new Date() } },
    { new: true, sort: { createdAt: 1 } }
  );
}

async function processJob(log) {
  logger.info(`Processing job ${log._id}: sending to ${log.number}`);

  let device;
  try {
    device = await selectDevice();
  } catch (err) {
    await SmsLog.findByIdAndUpdate(log._id, {
      status: 'failed',
      lockedAt: null,
      errorMessage: err.message,
    });
    logger.error(`No device available for ${log.number}: ${err.message}`);
    return;
  }

  try {
    const baseUrl = device.gatewayUrl.replace(/\/+$/, '');
    const authConfig = device.username && device.password
      ? { auth: { username: device.username, password: device.password } }
      : {};

    await axios.post(
      `${baseUrl}/message`,
      { message: log.message, phoneNumbers: [log.number] },
      {
        ...authConfig,
        timeout: 15000,
        headers: { 'Content-Type': 'application/json' },
      }
    );

    await Promise.all([
      SmsLog.findByIdAndUpdate(log._id, {
        status: 'sent',
        deviceId: device._id,
        deviceName: device.name,
        errorMessage: null,
        lockedAt: null,
      }),
      incrementDeviceUsage(device._id),
    ]);

    logger.info(`Sent to ${log.number} via "${device.name}"`);
  } catch (err) {
    const errorMsg = err.response
      ? `HTTP ${err.response.status}: ${JSON.stringify(err.response.data)}`
      : err.message;

    const doc = await SmsLog.findById(log._id);
    const retries = (doc?.retries ?? 0) + 1;

    if (retries < 3) {
      // Release lock so the job gets retried
      await SmsLog.findByIdAndUpdate(log._id, {
        lockedAt: null,
        deviceId: device._id,
        deviceName: device.name,
        errorMessage: errorMsg,
        retries,
      });
      logger.warn(`Job ${log._id} failed (attempt ${retries}/3), will retry: ${errorMsg}`);
    } else {
      await SmsLog.findByIdAndUpdate(log._id, {
        status: 'failed',
        lockedAt: null,
        deviceId: device._id,
        deviceName: device.name,
        errorMessage: errorMsg,
        retries,
      });
      logger.error(`Job ${log._id} permanently failed after ${retries} attempts: ${errorMsg}`);
    }
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomDelay() {
  // 2–5 second polite gap between sends
  return sleep(2000 + Math.floor(Math.random() * 3000));
}

async function pollLoop() {
  logger.info('Worker polling for jobs every 3s (no Redis required)…');

  while (running) {
    try {
      const job = await claimNextJob();
      if (job) {
        await processJob(job);
        await randomDelay();
      } else {
        await sleep(POLL_INTERVAL_MS);
      }
    } catch (err) {
      logger.error('Poll loop error:', err.message);
      await sleep(POLL_INTERVAL_MS);
    }
  }
}

process.on('SIGTERM', async () => {
  logger.info('Worker shutting down…');
  running = false;
  await mongoose.disconnect();
  process.exit(0);
});

process.on('SIGINT', async () => {
  logger.info('Worker interrupted, shutting down…');
  running = false;
  await mongoose.disconnect();
  process.exit(0);
});
