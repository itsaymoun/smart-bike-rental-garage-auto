const authenticateDevice = (req, res, next) => {
    const deviceKey = req.headers['x-device-key'];

    if (!deviceKey || deviceKey !== process.env.DEVICE_KEY) {
        return res.status(401).json({
            message: 'Device authentication failed.'
        });
    }

    next();
};

module.exports = authenticateDevice;