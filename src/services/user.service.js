const pool = require('../config/db');

// Get a user's profile
const getProfile = async (userId) => {
    const result = await pool.query(
        `SELECT user_id, full_name, email, national_id, role, created_at
         FROM users
         WHERE user_id = $1`,
        [userId]
    );

    return result.rows[0];
};

// Update a user's profile
const updateProfile = async (userId, userData) => {
    const { full_name, email } = userData;

    const result = await pool.query(
        `UPDATE users
         SET full_name = COALESCE($1, full_name),
             email = COALESCE($2, email)
         WHERE user_id = $3
         RETURNING user_id, full_name, email, national_id, role, created_at`,
        [full_name, email, userId]
    );

    return result.rows[0];
};

// Get a user's rental statistics
const getStats = async (userId) => {
    const result = await pool.query(
        `SELECT
            COUNT(r.rental_id) AS total_rentals,
            COUNT(r.rental_id) FILTER (
                WHERE r.rental_status = 'completed'
            ) AS completed_rentals,
            COALESCE(SUM(ts.distance_km), 0) AS total_distance_km,
            COALESCE(SUM(ts.co2_saved_kg), 0) AS total_co2_saved_kg
         FROM rentals r
         LEFT JOIN trip_summaries ts
            ON r.rental_id = ts.rental_id
         WHERE r.user_id = $1`,
        [userId]
    );

    return result.rows[0];
};

module.exports = {
    getProfile,
    updateProfile,
    getStats
};