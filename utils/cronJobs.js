const cron = require('node-cron');
const Device = require('../models/Device');
const logger = require('./logger');

function startCronJobs() {
  // Reset usedToday for all devices at midnight every day
  cron.schedule('0 0 * * *', async () => {
    try {
      const result = await Device.updateMany({}, { $set: { usedToday: 0 } });
      logger.info(`Daily reset: cleared usedToday for ${result.modifiedCount} device(s)`);
    } catch (err) {
      logger.error('Daily reset cron job failed:', err.message);
    }
  });

  logger.info('Cron jobs registered: daily SMS counter reset at midnight');
}

module.exports = { startCronJobs };
