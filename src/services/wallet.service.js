const pool = require('../config/db');
const HttpError = require('../utils/httpError');
const withTransaction = require('../utils/transaction');

const TRANSACTION_COLUMNS = `
    t.transaction_id, t.transaction_type, t.amount::float AS amount,
    t.payment_method, t.status, t.balance_after::float AS balance_after,
    t.rental_id, t.created_at`;

// Get a rider's wallet
const getWallet = async (userId) => {
    const result = await pool.query(
        `SELECT balance::float AS balance, updated_at
         FROM wallets
         WHERE user_id = $1`,
        [userId]
    );

    return result.rows[0];
};

// Get a rider's transactions, newest first
const getTransactions = async (userId) => {
    const result = await pool.query(
        `SELECT ${TRANSACTION_COLUMNS}
         FROM transactions t
         JOIN wallets w ON w.wallet_id = t.wallet_id
         WHERE w.user_id = $1
         ORDER BY t.created_at DESC, t.transaction_id DESC`,
        [userId]
    );

    return result.rows;
};

// Open a top-up. The balance changes only when the payment succeeds.
const startTopUp = async (userId, { amount, payment_method }) => {
    const result = await pool.query(
        `INSERT INTO transactions AS t
            (wallet_id, transaction_type, amount, payment_method, status)
         SELECT wallet_id, 'top_up', $2, $3, 'pending'
         FROM wallets
         WHERE user_id = $1
         RETURNING ${TRANSACTION_COLUMNS}`,
        [userId, amount, payment_method]
    );

    return result.rows[0];
};

// Close a top-up with the payment result: success, failed or cancelled
const finishTopUp = (userId, transactionId, outcome) =>
    withTransaction(async (client) => {
        // Lock both rows, so a payment can't be added twice
        const found = await client.query(
            `SELECT t.status, t.amount, t.wallet_id
             FROM transactions t
             JOIN wallets w ON w.wallet_id = t.wallet_id
             WHERE t.transaction_id = $1
               AND t.transaction_type = 'top_up'
               AND w.user_id = $2
             FOR UPDATE`,
            [transactionId, userId]
        );
        const topUp = found.rows[0];

        if (!topUp) throw new HttpError(404, 'Top-up not found');
        if (topUp.status !== 'pending') {
            throw new HttpError(409, 'This payment is already finished');
        }

        const wallet = await client.query(
            `UPDATE wallets
             SET balance = balance + $2, updated_at = NOW()
             WHERE wallet_id = $1
             RETURNING balance`,
            [topUp.wallet_id, outcome === 'success' ? topUp.amount : 0]
        );
        const result = await client.query(
            `UPDATE transactions AS t
             SET status = $2, balance_after = $3
             WHERE t.transaction_id = $1
             RETURNING ${TRANSACTION_COLUMNS}`,
            [transactionId, outcome, wallet.rows[0].balance]
        );

        return result.rows[0];
    });

module.exports = {
    getWallet,
    getTransactions,
    startTopUp,
    finishTopUp
};
