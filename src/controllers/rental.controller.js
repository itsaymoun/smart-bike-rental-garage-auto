const rentalService = require('../services/rental.service');
const { pricing } = require('../config/pricing');
const { checkId, normalizeQrCode } = require('../utils/validators');

// Scan a bike: unlock it and start the rental
const startRental = async (req, res, next) => {
    try {
        const qrCode = normalizeQrCode(req.body?.qr_code);

        if (!qrCode) {
            return res.status(400).json({
                message: 'Bike code is required'
            });
        }

        const rental = await rentalService.startRental(req.user.user_id, qrCode);

        res.status(201).json({ rental, pricing });
    } catch (error) {
        next(error);
    }
};

// Get the rental in progress, or null
const getActiveRental = async (req, res, next) => {
    try {
        const rental = await rentalService.getActiveRental(req.user.user_id);

        res.json({ rental, pricing });
    } catch (error) {
        next(error);
    }
};

// Get current rider's finished rentals
const getRentals = async (req, res, next) => {
    try {
        const rentals = await rentalService.getRentals(req.user.user_id);

        res.json({ rentals });
    } catch (error) {
        next(error);
    }
};

// Get one rental with its receipt and trip summary
const getRental = async (req, res, next) => {
    try {
        const rental =
            checkId(req.params.id) &&
            (await rentalService.getRental(req.user.user_id, req.params.id));

        if (!rental) {
            return res.status(404).json({
                message: 'Rental not found'
            });
        }

        res.json({ rental });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    startRental,
    getActiveRental,
    getRentals,
    getRental
};
