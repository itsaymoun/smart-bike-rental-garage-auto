// Prices in EGP. These are the assumptions written in schema/03_seed_data.sql.
const pricing = {
    unlock_fee: 5,
    per_minute: 1,
    minimum_balance: 30
};

const CALORIES_PER_KM = 30;
const CO2_SAVED_G_PER_KM = 120;

// Every started minute counts
const fareFor = (durationSeconds) =>
    pricing.unlock_fee +
    Math.max(1, Math.ceil(durationSeconds / 60)) * pricing.per_minute;

module.exports = {
    pricing,
    fareFor,
    CALORIES_PER_KM,
    CO2_SAVED_G_PER_KM
};
