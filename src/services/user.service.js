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
            COUNT(*)::int AS total_rentals,
            COUNT(*) FILTER (
                WHERE status = 'completed'
            )::int AS completed_rentals,
            COALESCE(SUM(distance_km), 0)::float AS total_distance_km,
            (COALESCE(SUM(co2_saved_g), 0) / 1000)::float AS total_co2_saved_kg
         FROM rentals
         WHERE user_id = $1`,
        [userId]
    );

    return result.rows[0];
};

module.exports = {
    getProfile,
    updateProfile,
    getStats
};