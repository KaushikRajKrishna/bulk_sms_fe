// MongoDB-backed queue — no Redis required.
// Jobs are SmsLog documents with status='queued'.
// The worker atomically claims them via findOneAndUpdate.
const SmsLog = require('../models/SmsLog');

async function addJob({ number, message }) {
  const log = await SmsLog.create({ number, message, status: 'queued' });
  return log;
}

module.exports = { addJob };
