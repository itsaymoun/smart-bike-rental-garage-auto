const express = require('express');
const reportController = require('../controllers/report.controller');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// Riders send reports, admins answer them in /admin
router.use(authenticate, authorize('rider'));

// Get current rider's reports
router.get('/', reportController.getReports);

// Send a report
router.post('/', reportController.createReport);

module.exports = router;
