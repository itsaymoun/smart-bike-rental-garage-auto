// Messages for the unique constraints a user can hit
const DUPLICATE_MESSAGES = {
    users_email_key: 'Email is already registered',
    users_national_id_key: 'National ID is already registered'
};

// Turn an error into a status and a message that is safe to show the client
const toResponse = (err) => {
    // PostgreSQL: unique constraint violated
    if (err.code === '23505') {
        return {
            status: 409,
            message: DUPLICATE_MESSAGES[err.constraint] || 'This record already exists'
        };
    }

    // PostgreSQL: CHECK constraint violated, or value too long
    if (err.code === '23514' || err.code === '22001') {
        return { status: 400, message: 'Invalid data' };
    }

    if (err.type === 'entity.parse.failed') {
        return { status: 400, message: 'Request body is not valid JSON' };
    }

    const status = err.statusCode || err.status;

    if (status >= 400 && status < 500) {
        return { status, message: err.message };
    }

    return { status: 500, message: 'Internal Server Error' };
};

const errorHandler = (err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    const { status, message } = toResponse(err);

    // Full details stay in the server log only
    if (status >= 500) {
        console.error(err.stack);
    }

    res.status(status).json({ message });
};

module.exports = errorHandler;
