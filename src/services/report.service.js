const pool = require('../config/db');
const HttpError = require('../utils/httpError');
const withTransaction = require('../utils/transaction');

const REPORT_QUERY = `
    SELECT
        r.report_id, r.report_type, r.description, r.proof_url, r.status,
        r.resolution_note, r.created_at, r.resolved_at,
        u.full_name AS rider_name, u.email AS rider_email,
        b.bike_id, b.qr_code, b.status AS bike_status,
        r.rental_id,
        c.amount::float AS amount_charged,
        f.refund_request_id,
        f.amount::float AS refund_amount,
        f.status AS refund_status
    FROM reports r
    JOIN users u ON u.user_id = r.user_id
    LEFT JOIN rentals n ON n.rental_id = r.rental_id
    LEFT JOIN bikes b ON b.bike_id = COALESCE(r.bike_id, n.bike_id)
    LEFT JOIN transactions c
        ON c.rental_id = r.rental_id AND c.transaction_type = 'charge'
    LEFT JOIN refund_requests f ON f.report_id = r.report_id`;

// Get all reports for the admins: open ones first, then newest first (A-07)
const getReports = async () => {
    const result = await pool.query(
        `${REPORT_QUERY}
         ORDER BY (r.status = 'open') DESC, r.created_at DESC, r.report_id DESC`
    );

    return result.rows;
};

// Get a rider's own reports, newest first
const getRiderReports = async (userId) => {
    const result = await pool.query(
        `${REPORT_QUERY}
         WHERE r.user_id = $1
         ORDER BY r.created_at DESC, r.report_id DESC`,
        [userId]
    );

    return result.rows;
};

// Report a damaged bike or a problem with it (R-13)
const reportBike = (userId, { report_type, qrCode, description }) =>
    withTransaction(async (client) => {
        const found = await client.query(
            'SELECT bike_id, status FROM bikes WHERE qr_code = $1 FOR UPDATE',
            [qrCode]
        );
        const bike = found.rows[0];

        if (!bike) throw new HttpError(404, 'No bike has this code');

        const result = await client.query(
            `INSERT INTO reports (user_id, bike_id, report_type, description)
             VALUES ($1, $2, $3, $4)
             RETURNING report_id`,
            [userId, bike.bike_id, report_type, description]
        );

        // Nobody should rent a bike that was just reported damaged.
        // A bike that is out on a rental changes when it is docked.
        if (report_type === 'damage' && bike.status === 'available') {
            await client.query(
                "UPDATE bikes SET status = 'damaged' WHERE bike_id = $1",
                [bike.bike_id]
            );
        }

        return result.rows[0];
    });

// Report a special case about a finished rental and ask for a refund (R-14)
const requestRefund = (userId, { rentalId, amount, description, proofUrl }) =>
    withTransaction(async (client) => {
        // Lock the rental, so the same charge can't be claimed twice
        const found = await client.query(
            `SELECT t.amount
             FROM rentals r
             JOIN transactions t
                ON t.rental_id = r.rental_id AND t.transaction_type = 'charge'
             WHERE r.rental_id = $1 AND r.user_id = $2 AND r.status = 'completed'
             FOR UPDATE OF r`,
            [rentalId, userId]
        );

        if (!found.rowCount) throw new HttpError(404, 'Rental not found');

        if (amount > Number(found.rows[0].amount)) {
            throw new HttpError(400, 'You can\'t ask for more than you were charged');
        }

        const earlier = await client.query(
            `SELECT 1
             FROM refund_requests f
             JOIN reports r ON r.report_id = f.report_id
             WHERE r.rental_id = $1 AND f.status IN ('pending', 'approved')`,
            [rentalId]
        );

        if (earlier.rowCount) {
            throw new HttpError(409, 'You already have a refund request for this rental');
        }

        const result = await client.query(
            `INSERT INTO reports (user_id, rental_id, report_type, description, proof_url)
             VALUES ($1, $2, 'special_case', $3, $4)
             RETURNING report_id`,
            [userId, rentalId, description, proofUrl]
        );

        await client.query(
            'INSERT INTO refund_requests (report_id, amount) VALUES ($1, $2)',
            [result.rows[0].report_id, amount]
        );

        return result.rows[0];
    });

const closeReport = (client, reportId, adminId, note) =>
    client.query(
        `UPDATE reports
         SET status = 'resolved', resolution_note = $2,
             resolved_by = $3, resolved_at = NOW()
         WHERE report_id = $1`,
        [reportId, note, adminId]
    );

// Mark a report as resolved (A-06)
const resolveReport = (reportId, adminId, note) =>
    withTransaction(async (client) => {
        const found = await client.query(
            'SELECT status FROM reports WHERE report_id = $1 FOR UPDATE',
            [reportId]
        );

        if (!found.rowCount) throw new HttpError(404, 'Report not found');
        if (found.rows[0].status !== 'open') {
            throw new HttpError(409, 'This report is already resolved');
        }

        const refund = await client.query(
            "SELECT 1 FROM refund_requests WHERE report_id = $1 AND status = 'pending'",
            [reportId]
        );

        if (refund.rowCount) {
            throw new HttpError(409, 'Approve or reject the refund to close this report');
        }

        await closeReport(client, reportId, adminId, note);
    });

// Approve or reject a refund. This also closes its report (A-06).
const decideRefund = (refundId, adminId, decision, note) =>
    withTransaction(async (client) => {
        const found = await client.query(
            `SELECT f.status, f.amount, f.report_id, r.user_id
             FROM refund_requests f
             JOIN reports r ON r.report_id = f.report_id
             WHERE f.refund_request_id = $1
             FOR UPDATE`,
            [refundId]
        );
        const refund = found.rows[0];

        if (!refund) throw new HttpError(404, 'Refund request not found');
        if (refund.status !== 'pending') {
            throw new HttpError(409, `This refund is already ${refund.status}`);
        }

        await client.query(
            `UPDATE refund_requests
             SET status = $2, admin_note = $3, reviewed_by = $4, reviewed_at = NOW()
             WHERE refund_request_id = $1`,
            [refundId, decision, note, adminId]
        );
        await closeReport(client, refund.report_id, adminId, note);

        if (decision === 'approved') {
            await client.query(
                `WITH credited AS (
                     UPDATE wallets
                     SET balance = balance + $2, updated_at = NOW()
                     WHERE user_id = $1
                     RETURNING wallet_id, balance
                 )
                 INSERT INTO transactions
                     (wallet_id, refund_request_id, transaction_type, amount, balance_after)
                 SELECT wallet_id, $3, 'refund', $2, balance
                 FROM credited`,
                [refund.user_id, refund.amount, refundId]
            );
        }
    });

module.exports = {
    getReports,
    getRiderReports,
    reportBike,
    requestRefund,
    resolveReport,
    decideRefund
};
