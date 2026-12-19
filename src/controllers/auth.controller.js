const jwt = require('jsonwebtoken');
const authService = require('../services/auth.service');
const {
    normalizeEmail,
    checkFullName,
    checkEmail,
    checkPassword,
    checkNationalId
} = require('../utils/validators');

// Register a new rider
const register = async (req, res, next) => {
    try {
        const { full_name, email, password, national_id } = req.body || {};

        if (!full_name || !email || !password || !national_id) {
            return res.status(400).json({
                message: 'All fields are required'
            });
        }

        const validationError =
            checkFullName(full_name) ||
            checkEmail(email) ||
            checkPassword(password) ||
            checkNationalId(national_id);

        if (validationError) {
            return res.status(400).json({
                message: validationError
            });
        }

        const user = await authService.createUser({
            full_name: full_name.trim(),
            email: normalizeEmail(email),
            password,
            national_id
        });

        res.status(201).json({
            message: 'Registration successful',
            user
        });

    } catch (error) {
        next(error);
    }
};

// Login an existing user
const login = async (req, res, next) => {
    try {
        const { email, password } = req.body || {};

        if (!email || !password) {
            return res.status(400).json({
                message: 'Email and password are required'
            });
        }

        if (typeof email !== 'string' || typeof password !== 'string') {
            return res.status(400).json({
                message: 'Email and password must be text'
            });
        }

        const user = await authService.findUserByEmail(
            normalizeEmail(email)
        );

        if (!user) {
            return res.status(401).json({
                message: 'Invalid email or password'
            });
        }

        const passwordMatch = await authService.verifyPassword(
            password,
            user.password_hash
        );

        if (!passwordMatch) {
            return res.status(401).json({
                message: 'Invalid email or password'
            });
        }

        const token = jwt.sign(
            {
                user_id: user.user_id,
                role: user.role
            },
            process.env.JWT_SECRET,
            { expiresIn: '1d' }
        );

        res.json({
            message: 'Login successful',
            token,
            user: {
                user_id: user.user_id,
                full_name: user.full_name,
                email: user.email,
                role: user.role
            }
        });

    } catch (error) {
        next(error);
    }
};

module.exports = { register, login };