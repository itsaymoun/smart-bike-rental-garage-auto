const express = require('express');
const rentalController = require('../controllers/rental.controller');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// Only riders can rent
router.use(authenticate, authorize('rider'));

// Start a rental by scanning a bike
router.post('/', rentalController.startRental);

// Get finished rentals
router.get('/', rentalController.getRentals);

// Get the rental in progress (must come before /:id)
router.get('/active', rentalController.getActiveRental);

// Get one rental with its receipt
router.get('/:id', rentalController.getRental);

module.exports = router;
