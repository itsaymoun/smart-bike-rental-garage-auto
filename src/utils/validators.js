const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NATIONAL_ID_PATTERN = /^[0-9]{14}$/;

// Emails are stored in lowercase so one address can't own two accounts
const normalizeEmail = (email) => email.trim().toLowerCase();

// Each check returns an error message, or null if the value is valid
const checkFullName = (value) => {
    if (typeof value !== 'string' || !value.trim()) {
        return 'Full name is required';
    }

    return value.trim().length > 100
        ? 'Full name must be at most 100 characters'
        : null;
};

const checkEmail = (value) => {
    if (typeof value !== 'string' || !EMAIL_PATTERN.test(value.trim())) {
        return 'A valid email is required';
    }

    return value.trim().length > 255
        ? 'Email must be at most 255 characters'
        : null;
};

const checkPassword = (value) => {
    if (typeof value !== 'string' || value.length < 8) {
        return 'Password must be at least 8 characters';
    }

    // bcrypt ignores everything after 72 bytes
    return Buffer.byteLength(value) > 72
        ? 'Password must be at most 72 bytes'
        : null;
};

const checkNationalId = (value) =>
    typeof value === 'string' && NATIONAL_ID_PATTERN.test(value)
        ? null
        : 'National ID must be a string of exactly 14 digits';

const PAYMENT_METHODS = ['visa', 'mastercard', 'instapay', 'vodafone_cash'];

const checkTopUp = (amount, paymentMethod) => {
    if (!Number.isInteger(amount) || amount < 10 || amount > 5000) {
        return 'Amount must be a whole number from 10 to 5000 EGP';
    }

    return PAYMENT_METHODS.includes(paymentMethod)
        ? null
        : `Payment method must be one of: ${PAYMENT_METHODS.join(', ')}`;
};

// Reasons, notes and descriptions
const checkText = (value, label) => {
    if (typeof value !== 'string' || !value.trim()) {
        return `${label} is required`;
    }

    return value.trim().length > 1000
        ? `${label} must be at most 1000 characters`
        : null;
};

const checkRefundAmount = (value) =>
    Number.isFinite(value) && value > 0 && Number(value.toFixed(2)) === value
        ? null
        : 'Amount must be more than 0, with at most 2 decimals';

// Optional. Only web links, because admins open them.
const checkProofUrl = (value) => {
    if (value === undefined || value === null || value === '') return null;

    const isWebLink =
        typeof value === 'string' &&
        value.length <= 500 &&
        /^https?:\/\//i.test(value.trim()) &&
        URL.canParse(value.trim());

    return isWebLink ? null : 'Proof must be a link that starts with https://';
};

// True for an id that fits a PostgreSQL INT
const checkId = (value) => /^[1-9][0-9]{0,8}$/.test(String(value));

const checkLocation = (latitude, longitude) =>
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180;

// Codes are printed in capitals, but people may type them any way
const normalizeQrCode = (value) =>
    typeof value === 'string' ? value.trim().toUpperCase() : '';

module.exports = {
    normalizeEmail,
    checkFullName,
    checkEmail,
    checkPassword,
    checkNationalId,
    checkTopUp,
    checkText,
    checkRefundAmount,
    checkProofUrl,
    checkId,
    checkLocation,
    normalizeQrCode
};
