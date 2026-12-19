const express = require('express');
const adminController = require('../controllers/admin.controller');
const { authenticate, authorize } = require('../middleware/auth');
const { checkId } = require('../utils/validators');

const router = express.Router();

// Every route here is for admins only (A-01)
router.use(authenticate, authorize('admin'));

router.param('id', (req, res, next, id) => {
    if (checkId(id)) return next();

    res.status(404).json({
        message: 'Record not found'
    });
});

// Live numbers, bikes and stations
router.get('/dashboard', adminController.getDashboard);

// Bikes and maintenance
router.get('/bikes', adminController.getBikes);
router.get('/bikes/:id/qr', adminController.getQrCode);
router.post('/bikes/:id/flag', adminController.flagBike);
router.post('/bikes/:id/repair', adminController.repairBike);

// Reports and refunds
router.get('/reports', adminController.getReports);
router.post('/reports/:id/resolve', adminController.resolveReport);
router.post('/refunds/:id/decision', adminController.decideRefund);

module.exports = router;
