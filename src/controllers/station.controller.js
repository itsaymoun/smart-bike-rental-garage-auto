const stationService = require('../services/station.service');

// Get all stations with their live bike counts
const getStations = async (req, res, next) => {
    try {
        const stations = await stationService.getStations();

        res.json({ stations });
    } catch (error) {
        next(error);
    }
};

module.exports = { getStations };
