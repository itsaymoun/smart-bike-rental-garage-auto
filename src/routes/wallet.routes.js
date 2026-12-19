const express = require('express');
const walletController = require('../controllers/wallet.controller');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// Only riders have a wallet
router.use(authenticate, authorize('rider'));

// Get the balance
router.get('/', walletController.getWallet);

// Get the transaction history
router.get('/transactions', walletController.getTransactions);

// Open a top-up
router.post('/top-ups', walletController.startTopUp);

// Finish a top-up with a simulated payment result
router.post('/top-ups/:id/simulate', walletController.finishTopUp);

module.exports = router;
