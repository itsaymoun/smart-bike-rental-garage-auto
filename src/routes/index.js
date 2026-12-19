const express = require('express');
const authRoutes = require('./auth.routes');
const usersRoutes = require('./users.routes');
const stationsRoutes = require('./stations.routes');
const walletRoutes = require('./wallet.routes');
const rentalsRoutes = require('./rentals.routes');
const devicesRoutes = require('./devices.routes');
const reportsRoutes = require('./reports.routes');
const adminRoutes = require('./admin.routes');

const router = express.Router();

// Authentication routes
router.use('/auth', authRoutes);

// User routes
router.use('/users', usersRoutes);

// Station routes
router.use('/stations', stationsRoutes);

// Wallet routes
router.use('/wallet', walletRoutes);

// Rental routes
router.use('/rentals', rentalsRoutes);

// Dock and tracker routes
router.use('/devices', devicesRoutes);

// Rider report routes
router.use('/reports', reportsRoutes);

// Admin routes
router.use('/admin', adminRoutes);

// API test route
router.get('/', (req, res) => {
    res.json({
        message: 'Smart Bike Rental API is working!'
    });
});

module.exports = router;