const express = require('express');
const router = express.Router();
const { sendSms, getLogs, getStats } = require('../controllers/smsController');
const { testConnection } = require('../controllers/deviceController');

router.post('/send-sms', sendSms);
router.get('/logs', getLogs);
router.get('/stats', getStats);
router.get('/test-connection/:deviceId', testConnection);

module.exports = router;
