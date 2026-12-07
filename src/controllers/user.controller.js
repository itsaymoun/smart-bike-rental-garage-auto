const userService = require('../services/user.service');

// Get current user's profile
const getProfile = async (req, res, next) => {
    try {
        const user = await userService.getProfile(req.user.user_id);

        if (!user) {
            return res.status(404).json({
                message: 'User not found'
            });
        }

        res.json({ user });
    } catch (error) {
        next(error);
    }
};

// Update current user's profile
const updateProfile = async (req, res, next) => {
    try {
        const { full_name, email } = req.body;

        if (full_name === undefined && email === undefined) {
            return res.status(400).json({
                message: 'Provide a name or email to update'
            });
        }

        const user = await userService.updateProfile(
            req.user.user_id,
            { full_name, email }
        );

        res.json({
            message: 'Profile updated successfully',
            user
        });
    } catch (error) {
        next(error);
    }
};

// Get current user's rental statistics
const getStats = async (req, res, next) => {
    try {
        const stats = await userService.getStats(req.user.user_id);

        res.json({ stats });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getProfile,
    updateProfile,
    getStats
};