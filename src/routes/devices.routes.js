const express = require('express');
const deviceController = require('../controllers/device.controller');
const authenticateDevice = require('../middleware/deviceAuth');

const router = express.Router();

// Docks and trackers use the device key, not a user token
router.use(authenticateDevice);

// A dock locked a bike, which ends its rental
router.post('/dock', deviceController.dockBike);

// A tracker sent the bike's position
router.post('/location', deviceController.recordLocation);

module.exports = router;
