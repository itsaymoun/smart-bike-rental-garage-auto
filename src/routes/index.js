const express = require('express');
const authRoutes = require('./auth.routes');

const router = express.Router();

// Authentication routes
router.use('/auth', authRoutes);

// API test route
router.get('/', (req, res) => {
    res.json({
        message: 'Smart Bike Rental API is working!'
    });
});

module.exports = router;