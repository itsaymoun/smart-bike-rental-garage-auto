const pool = require('../config/db');

// Runs `work` in one database transaction: all of it is saved, or none of it
const withTransaction = async (work) => {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const result = await work(client);

        await client.query('COMMIT');

        return result;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};

module.exports = withTransaction;
