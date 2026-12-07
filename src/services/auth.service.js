const bcrypt = require('bcrypt');
const pool = require('../config/db');

// Register a new rider
const createUser = async (userData) => {
    const { full_name, email, password, national_id } = userData;

    const passwordHash = await bcrypt.hash(password, 10);

    const result = await pool.query(
        `INSERT INTO users
        (full_name, email, password_hash, national_id, role)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING user_id, full_name, email, role`,
        [full_name, email, passwordHash, national_id, 'rider']
    );

    return result.rows[0];
};

// Find user by email
const findUserByEmail = async (email) => {
    const result = await pool.query(
        'SELECT * FROM users WHERE email = $1',
        [email]
    );

    return result.rows[0];
};

// Verify password
const verifyPassword = async (password, passwordHash) => {
    return bcrypt.compare(password, passwordHash);
};

module.exports = {
    createUser,
    findUserByEmail,
    verifyPassword
};  