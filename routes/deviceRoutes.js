const express = require('express');
const router = express.Router();
const {
  getDevices,
  createDevice,
  updateDevice,
  deleteDevice,
  testConnection,
} = require('../controllers/deviceController');

router.get('/', getDevices);
router.post('/', createDevice);
router.put('/:id', updateDevice);
router.delete('/:id', deleteDevice);
router.get('/test/:deviceId', testConnection);

module.exports = router;
