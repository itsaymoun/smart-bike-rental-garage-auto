const walletService = require('../services/wallet.service');
const { pricing } = require('../config/pricing');
const { checkId, checkTopUp } = require('../utils/validators');

const OUTCOMES = ['success', 'failed', 'cancelled'];

// Get current rider's balance
const getWallet = async (req, res, next) => {
    try {
        const wallet = await walletService.getWallet(req.user.user_id);

        if (!wallet) {
            return res.status(404).json({
                message: 'Wallet not found'
            });
        }

        res.json({ wallet, pricing });
    } catch (error) {
        next(error);
    }
};

// Get current rider's transaction history
const getTransactions = async (req, res, next) => {
    try {
        const transactions = await walletService.getTransactions(req.user.user_id);

        res.json({ transactions });
    } catch (error) {
        next(error);
    }
};

// Open a top-up that waits for the payment
const startTopUp = async (req, res, next) => {
    try {
        const { amount, payment_method } = req.body || {};
        const validationError = checkTopUp(amount, payment_method);

        if (validationError) {
            return res.status(400).json({
                message: validationError
            });
        }

        const transaction = await walletService.startTopUp(req.user.user_id, {
            amount,
            payment_method
        });

        if (!transaction) {
            return res.status(404).json({
                message: 'Wallet not found'
            });
        }

        res.status(201).json({ transaction });
    } catch (error) {
        next(error);
    }
};

// There is no real payment provider, so the rider picks the result.
// Turned off in production.
const finishTopUp = async (req, res, next) => {
    try {
        if (process.env.NODE_ENV === 'production') {
            return res.status(404).json({
                message: 'Route not found'
            });
        }

        const { outcome } = req.body || {};

        if (!OUTCOMES.includes(outcome)) {
            return res.status(400).json({
                message: `Outcome must be one of: ${OUTCOMES.join(', ')}`
            });
        }

        if (!checkId(req.params.id)) {
            return res.status(404).json({
                message: 'Top-up not found'
            });
        }

        const transaction = await walletService.finishTopUp(
            req.user.user_id,
            req.params.id,
            outcome
        );

        res.json({ transaction });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getWallet,
    getTransactions,
    startTopUp,
    finishTopUp
};
