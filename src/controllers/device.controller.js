const rentalService = require('../services/rental.service');
const { checkId, checkLocation, normalizeQrCode } = require('../utils/validators');

// A dock locked a bike
const dockBike = async (req, res, next) => {
    try {
        const { qr_code, station_id } = req.body || {};
        const qrCode = normalizeQrCode(qr_code);

        if (!qrCode || !checkId(station_id)) {
            return res.status(400).json({
                message: 'qr_code and station_id are required'
            });
        }

        const rental = await rentalService.dockBike(qrCode, station_id);

        res.json({
            message: 'Bike docked and rental ended',
            rental
        });
    } catch (error) {
        next(error);
    }
};

// A bike's tracker sent its position
const recordLocation = async (req, res, next) => {
    try {
        const { qr_code, latitude, longitude } = req.body || {};
        const qrCode = normalizeQrCode(qr_code);

        if (!qrCode || !checkLocation(latitude, longitude)) {
            return res.status(400).json({
                message: 'qr_code and a valid latitude and longitude are required'
            });
        }

        await rentalService.recordLocation(qrCode, { latitude, longitude });

        res.status(201).json({
            message: 'Location saved'
        });
    } catch (error) {
        next(error);
    }
};

module.exports = { dockBike, recordLocation };
