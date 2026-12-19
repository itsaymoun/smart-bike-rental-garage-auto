const express = require('express');
const stationController = require('../controllers/station.controller');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// All station routes require authentication
router.use(authenticate);

// Get all stations with their live bike counts
router.get('/', stationController.getStations);

module.exports = router;
