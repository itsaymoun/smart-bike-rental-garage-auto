const express = require('express');
const userController = require('../controllers/user.controller');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// All user routes require authentication
router.use(authenticate);

// Get current user's profile
router.get('/me', userController.getProfile);

// Update current user's profile
router.patch('/me', userController.updateProfile);

// Get current user's rental statistics
router.get('/me/stats', userController.getStats);

module.exports = router;