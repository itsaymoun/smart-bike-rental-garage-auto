const QRCode = require('qrcode');
const adminService = require('../services/admin.service');
const reportService = require('../services/report.service');
const { checkText } = require('../utils/validators');

// Get live numbers, bikes and stations
const getDashboard = async (req, res, next) => {
    try {
        res.json(await adminService.getDashboard());
    } catch (error) {
        next(error);
    }
};

// Get all bikes
const getBikes = async (req, res, next) => {
    try {
        res.json({ bikes: await adminService.getBikes() });
    } catch (error) {
        next(error);
    }
};

// Flag a bike for maintenance
const flagBike = async (req, res, next) => {
    try {
        const { reason } = req.body || {};
        const validationError = checkText(reason, 'Reason');

        if (validationError) {
            return res.status(400).json({
                message: validationError
            });
        }

        await adminService.flagBike(req.params.id, req.user.user_id, reason.trim());

        res.status(201).json({
            message: 'Bike flagged for maintenance'
        });
    } catch (error) {
        next(error);
    }
};

// Put a repaired bike back in service
const repairBike = async (req, res, next) => {
    try {
        await adminService.repairBike(req.params.id);

        res.json({
            message: 'Bike marked as repaired'
        });
    } catch (error) {
        next(error);
    }
};

// Get a bike's QR code as an SVG image to print
const getQrCode = async (req, res, next) => {
    try {
        const code = await adminService.getQrCode(req.params.id);

        if (!code) {
            return res.status(404).json({
                message: 'Bike not found'
            });
        }

        res.type('svg').send(await QRCode.toString(code, { type: 'svg', margin: 4 }));
    } catch (error) {
        next(error);
    }
};

// Get all reports
const getReports = async (req, res, next) => {
    try {
        res.json({ reports: await reportService.getReports() });
    } catch (error) {
        next(error);
    }
};

// Resolve a report with a note for the rider
const resolveReport = async (req, res, next) => {
    try {
        const { note } = req.body || {};
        const validationError = checkText(note, 'Note');

        if (validationError) {
            return res.status(400).json({
                message: validationError
            });
        }

        await reportService.resolveReport(req.params.id, req.user.user_id, note.trim());

        res.json({
            message: 'Report resolved'
        });
    } catch (error) {
        next(error);
    }
};

// Approve or reject a refund with a note for the rider
const decideRefund = async (req, res, next) => {
    try {
        const { decision, note } = req.body || {};
        const validationError =
            (!['approved', 'rejected'].includes(decision) &&
                'Decision must be one of: approved, rejected') ||
            checkText(note, 'Note');

        if (validationError) {
            return res.status(400).json({
                message: validationError
            });
        }

        await reportService.decideRefund(
            req.params.id,
            req.user.user_id,
            decision,
            note.trim()
        );

        res.json({
            message: `Refund ${decision}`
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getDashboard,
    getBikes,
    flagBike,
    repairBike,
    getQrCode,
    getReports,
    resolveReport,
    decideRefund
};
