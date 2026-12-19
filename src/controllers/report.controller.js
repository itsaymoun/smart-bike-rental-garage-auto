const reportService = require('../services/report.service');
const {
    checkId,
    checkText,
    checkProofUrl,
    checkRefundAmount,
    normalizeQrCode
} = require('../utils/validators');

// Get current rider's reports and their outcome
const getReports = async (req, res, next) => {
    try {
        const reports = await reportService.getRiderReports(req.user.user_id);

        res.json({ reports });
    } catch (error) {
        next(error);
    }
};

// Report a bike, or ask for a refund with a special case
const createReport = async (req, res, next) => {
    try {
        const { report_type, qr_code, rental_id, amount, description, proof_url } =
            req.body || {};
        const isRefund = report_type === 'special_case';
        const qrCode = normalizeQrCode(qr_code);

        const validationError =
            (!['damage', 'problem', 'special_case'].includes(report_type) &&
                'Report type must be one of: damage, problem, special_case') ||
            (!isRefund && !qrCode && 'Bike code is required') ||
            (isRefund && !checkId(rental_id) && 'Rental is required') ||
            (isRefund && checkRefundAmount(amount)) ||
            checkText(description, 'Description') ||
            (isRefund && checkProofUrl(proof_url));

        if (validationError) {
            return res.status(400).json({
                message: validationError
            });
        }

        const report = isRefund
            ? await reportService.requestRefund(req.user.user_id, {
                  rentalId: rental_id,
                  amount,
                  description: description.trim(),
                  proofUrl: proof_url?.trim() || null
              })
            : await reportService.reportBike(req.user.user_id, {
                  report_type,
                  qrCode,
                  description: description.trim()
              });

        res.status(201).json({
            message: 'Report sent',
            report
        });
    } catch (error) {
        next(error);
    }
};

module.exports = { getReports, createReport };
