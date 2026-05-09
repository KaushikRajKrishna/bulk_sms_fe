const axios = require('axios');
const Device = require('../models/Device');
const logger = require('../utils/logger');

// GET /api/devices
exports.getDevices = async (req, res, next) => {
  try {
    const devices = await Device.find().sort({ createdAt: -1 });
    // Never send passwords to frontend
    const sanitized = devices.map((d) => {
      const obj = d.toJSON();
      obj.password = obj.password ? '••••••••' : '';
      return obj;
    });
    res.json(sanitized);
  } catch (err) {
    next(err);
  }
};

// POST /api/devices
exports.createDevice = async (req, res, next) => {
  try {
    const { name, gatewayUrl, username, password, dailyLimit, status } = req.body;
    const device = await Device.create({ name, gatewayUrl, username, password, dailyLimit, status });
    const obj = device.toJSON();
    obj.password = obj.password ? '••••••••' : '';
    res.status(201).json(obj);
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: err.message });
    }
    next(err);
  }
};

// PUT /api/devices/:id
exports.updateDevice = async (req, res, next) => {
  try {
    const { name, gatewayUrl, username, dailyLimit, status } = req.body;
    const updates = { name, gatewayUrl, username, dailyLimit, status };

    // Only update password if a real value was provided (not the masked placeholder)
    if (req.body.password && req.body.password !== '••••••••') {
      updates.password = req.body.password;
    }

    const device = await Device.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });

    if (!device) return res.status(404).json({ error: 'Device not found' });

    const obj = device.toJSON();
    obj.password = obj.password ? '••••••••' : '';
    res.json(obj);
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: err.message });
    }
    next(err);
  }
};

// DELETE /api/devices/:id
exports.deleteDevice = async (req, res, next) => {
  try {
    const device = await Device.findByIdAndDelete(req.params.id);
    if (!device) return res.status(404).json({ error: 'Device not found' });
    res.json({ message: 'Device deleted successfully' });
  } catch (err) {
    next(err);
  }
};

function isCgnatIp(url) {
  try {
    const host = new URL(url).hostname;
    const parts = host.split('.').map(Number);
    if (parts.length !== 4) return false;
    // 100.64.0.0/10 — carrier-grade NAT range, not reachable from LAN
    return parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127;
  } catch {
    return false;
  }
}

// GET /api/test-connection/:deviceId
exports.testConnection = async (req, res, next) => {
  try {
    const device = await Device.findById(req.params.deviceId);
    if (!device) return res.status(404).json({ error: 'Device not found' });

    const baseUrl = device.gatewayUrl.replace(/\/+$/, '');

    if (isCgnatIp(baseUrl)) {
      return res.json({
        success: false,
        message:
          'The IP address is in the carrier-grade NAT range (100.64–127.x.x.x) and cannot be reached from your server. ' +
          'Go to phone Settings → Wi-Fi → tap your network → IP address, and use that IP (e.g. 192.168.x.x) instead.',
        latency: 0,
        status: null,
      });
    }
    const authConfig = {};
    if (device.username && device.password) {
      authConfig.auth = { username: device.username, password: device.password };
    }

    const start = Date.now();
    try {
      // Single request to base URL with longer timeout for slower gateways
      const response = await axios.get(baseUrl, {
        ...authConfig,
        timeout: 10000,
        headers: { 'ngrok-skip-browser-warning': 'true' },
        // Accept any HTTP response — even 404 means the server is reachable
        validateStatus: () => true,
      });

      const latency = Date.now() - start;
      res.json({
        success: true,
        message: `Connected successfully (${latency}ms)`,
        latency,
        status: response.status,
      });
    } catch (connErr) {
      const latency = Date.now() - start;
      let reason = connErr.message;
      if (connErr.code === 'ECONNREFUSED') {
        reason = 'Connection refused by gateway URL';
      } else if (connErr.code === 'ETIMEDOUT' || connErr.code === 'ECONNABORTED') {
        reason = 'Gateway did not respond within 10 seconds';
      } else if (connErr.code === 'ENOTFOUND') {
        reason = 'Gateway hostname could not be resolved';
      }
      res.json({
        success: false,
        message: `Gateway unreachable: ${reason}`,
        latency,
        status: connErr.response?.status || null,
      });
    }
  } catch (err) {
    next(err);
  }
};
