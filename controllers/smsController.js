const SmsLog = require('../models/SmsLog');
const Device = require('../models/Device');
const logger = require('../utils/logger');

// POST /api/send-sms
exports.sendSms = async (req, res, next) => {
  try {
    const { message, numbers } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Message is required' });
    }
    if (!Array.isArray(numbers) || numbers.length === 0) {
      return res.status(400).json({ error: 'At least one phone number is required' });
    }

    const cleanNumbers = [...new Set(numbers.map((n) => String(n).trim()).filter(Boolean))];
    if (cleanNumbers.length === 0) {
      return res.status(400).json({ error: 'No valid phone numbers provided' });
    }

    const availableDevice = await Device.findOne({
      status: 'active',
      $expr: { $lt: ['$usedToday', '$dailyLimit'] },
    });
    if (!availableDevice) {
      return res.status(503).json({
        error: 'No active devices available. All devices may have reached their daily limit.',
      });
    }

    // Insert all jobs into MongoDB — the worker polls and picks them up
    const docs = await SmsLog.insertMany(
      cleanNumbers.map((number) => ({ number, message, status: 'queued' }))
    );

    logger.info(`Queued ${docs.length} SMS job(s) into MongoDB`);
    res.status(202).json({
      message: `${docs.length} message(s) queued for delivery`,
      queued: docs.length,
      jobs: docs.map((d) => ({ number: d.number, logId: d._id })),
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/logs
exports.getLogs = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const skip = (page - 1) * limit;
    const { status, search } = req.query;

    const filter = {};
    if (status && ['queued', 'sent', 'failed'].includes(status)) {
      filter.status = status;
    }
    if (search) {
      filter.$or = [
        { number: { $regex: search, $options: 'i' } },
        { message: { $regex: search, $options: 'i' } },
        { deviceName: { $regex: search, $options: 'i' } },
      ];
    }

    const [logs, total] = await Promise.all([
      SmsLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      SmsLog.countDocuments(filter),
    ]);

    res.json({
      logs,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/stats
exports.getStats = async (req, res, next) => {
  try {
    const [devices, sentToday, failed, queued] = await Promise.all([
      Device.find().lean(),
      SmsLog.countDocuments({
        status: 'sent',
        createdAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) },
      }),
      SmsLog.countDocuments({ status: 'failed' }),
      SmsLog.countDocuments({ status: 'queued' }),
    ]);

    const totalDevices = devices.length;
    const activeDevices = devices.filter((d) => d.status === 'active').length;
    const deviceStats = devices.map((d) => ({
      id: d._id,
      name: d.name,
      status: d.status,
      usedToday: d.usedToday,
      dailyLimit: d.dailyLimit,
      totalSent: d.totalSent,
      remainingToday: Math.max(0, d.dailyLimit - d.usedToday),
    }));

    res.json({
      totalDevices,
      activeDevices,
      sentToday,
      failed,
      queued,
      deviceStats,
    });
  } catch (err) {
    next(err);
  }
};
