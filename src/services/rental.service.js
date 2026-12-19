const pool = require('../config/db');
const HttpError = require('../utils/httpError');
const withTransaction = require('../utils/transaction');
const { routeKm } = require('../utils/distance');
const {
    pricing,
    fareFor,
    CALORIES_PER_KM,
    CO2_SAVED_G_PER_KM
} = require('../config/pricing');

// A rental with its bike, stations and charge, as the rider sees it
const RENTAL_QUERY = `
    SELECT
        r.rental_id, r.status, r.start_time, r.end_time,
        EXTRACT(EPOCH FROM
            COALESCE(r.end_time, LOCALTIMESTAMP) - r.start_time
        )::int AS duration_seconds,
        b.qr_code, b.model,
        s.name AS start_station,
        e.name AS end_station,
        r.distance_km::float AS distance_km,
        r.calories_burnt,
        r.co2_saved_g::float AS co2_saved_g,
        t.amount::float AS amount_charged,
        t.balance_after::float AS balance_after
    FROM rentals r
    JOIN bikes b ON b.bike_id = r.bike_id
    JOIN stations s ON s.station_id = r.start_station_id
    LEFT JOIN stations e ON e.station_id = r.end_station_id
    LEFT JOIN transactions t
        ON t.rental_id = r.rental_id AND t.transaction_type = 'charge'`;

const withFare = (rental) =>
    rental && { ...rental, fare: fareFor(rental.duration_seconds) };

// Get the rental a rider is on right now, if any
const getActiveRental = async (userId) => {
    const result = await pool.query(
        `${RENTAL_QUERY} WHERE r.user_id = $1 AND r.status = 'active'`,
        [userId]
    );

    return withFare(result.rows[0]) ?? null;
};

// Get a rider's finished rentals, newest first
const getRentals = async (userId) => {
    const result = await pool.query(
        `${RENTAL_QUERY}
         WHERE r.user_id = $1 AND r.status = 'completed'
         ORDER BY r.start_time DESC`,
        [userId]
    );

    return result.rows.map(withFare);
};

// Get one rental. Riders can only open their own.
const getRental = async (userId, rentalId) => {
    const result = await pool.query(
        `${RENTAL_QUERY} WHERE r.user_id = $1 AND r.rental_id = $2`,
        [userId, rentalId]
    );

    return withFare(result.rows[0]);
};

// Unlock a bike and start the timer (R-05, R-06, A-03)
const startRental = async (userId, qrCode) => {
    await withTransaction(async (client) => {
        // Lock the wallet first, so two scans by one rider run one after the other
        const wallet = await client.query(
            'SELECT balance FROM wallets WHERE user_id = $1 FOR UPDATE',
            [userId]
        );
        const active = await client.query(
            "SELECT 1 FROM rentals WHERE user_id = $1 AND status = 'active'",
            [userId]
        );

        if (active.rowCount) {
            throw new HttpError(409, 'You already have a bike out. Dock it before renting another');
        }

        const found = await client.query(
            'SELECT bike_id, status, station_id FROM bikes WHERE qr_code = $1 FOR UPDATE',
            [qrCode]
        );
        const bike = found.rows[0];

        if (!bike) throw new HttpError(404, 'No bike has this code');
        if (bike.status === 'rented') {
            throw new HttpError(409, 'Someone else is riding this bike');
        }
        if (bike.status !== 'available' || !bike.station_id) {
            throw new HttpError(409, 'This bike is out of service. Choose another one');
        }
        if (!wallet.rowCount || Number(wallet.rows[0].balance) < pricing.minimum_balance) {
            throw new HttpError(
                402,
                `You need at least ${pricing.minimum_balance} EGP in your wallet to start`
            );
        }

        await client.query(
            `INSERT INTO rentals (user_id, bike_id, start_station_id)
             VALUES ($1, $2, $3)`,
            [userId, bike.bike_id, bike.station_id]
        );
        await client.query(
            "UPDATE bikes SET status = 'rented', station_id = NULL WHERE bike_id = $1",
            [bike.bike_id]
        );
    });

    return getActiveRental(userId);
};

// A dock reports that a bike was locked: end the rental and charge it
// (A-04, A-05, R-07, R-11, R-17). Only a dock can end a rental.
const dockBike = async (qrCode, stationId) => {
    const { userId, rentalId } = await withTransaction(async (client) => {
        const found = await client.query(
            `SELECT r.rental_id, r.user_id, r.bike_id, r.start_time,
                    s.latitude::float AS latitude, s.longitude::float AS longitude
             FROM bikes b
             JOIN rentals r ON r.bike_id = b.bike_id AND r.status = 'active'
             JOIN stations s ON s.station_id = r.start_station_id
             WHERE b.qr_code = $1
             FOR UPDATE OF b, r`,
            [qrCode]
        );
        const rental = found.rows[0];

        if (!rental) throw new HttpError(404, 'This bike is not out on a rental');

        // Lock the station, so two bikes can't take the last free dock
        const stations = await client.query(
            `SELECT latitude::float AS latitude, longitude::float AS longitude, capacity
             FROM stations
             WHERE station_id = $1
             FOR UPDATE`,
            [stationId]
        );
        const station = stations.rows[0];

        if (!station) throw new HttpError(404, 'Station not found');

        const docked = await client.query(
            'SELECT COUNT(*)::int AS bikes FROM bikes WHERE station_id = $1',
            [stationId]
        );

        if (docked.rows[0].bikes >= station.capacity) {
            throw new HttpError(409, 'This station has no free dock');
        }

        const tracked = await client.query(
            `SELECT latitude::float AS latitude, longitude::float AS longitude
             FROM bike_locations
             WHERE bike_id = $1 AND recorded_at >= $2::timestamp
             ORDER BY recorded_at, bike_location_id`,
            [rental.bike_id, rental.start_time]
        );
        const distance = routeKm([rental, ...tracked.rows, station]);

        const ended = await client.query(
            `UPDATE rentals
             SET status = 'completed',
                 end_time = LOCALTIMESTAMP,
                 end_station_id = $2,
                 distance_km = $3,
                 calories_burnt = $4,
                 co2_saved_g = $5
             WHERE rental_id = $1
             RETURNING EXTRACT(EPOCH FROM end_time - start_time)::int AS duration_seconds`,
            [
                rental.rental_id,
                stationId,
                distance.toFixed(2),
                Math.round(distance * CALORIES_PER_KM),
                (distance * CO2_SAVED_G_PER_KM).toFixed(2)
            ]
        );

        // A bike that was flagged or reported damaged during the ride
        // can't be rented again until an admin checks it
        await client.query(
            `UPDATE bikes b
             SET station_id = $2,
                 status = CASE
                     WHEN EXISTS (
                         SELECT 1 FROM maintenance_flags f
                         WHERE f.bike_id = b.bike_id AND f.status = 'open'
                     ) THEN 'maintenance'
                     WHEN EXISTS (
                         SELECT 1 FROM reports d
                         WHERE d.bike_id = b.bike_id
                           AND d.report_type = 'damage'
                           AND d.status = 'open'
                           AND d.created_at >= $3::timestamp
                     ) THEN 'damaged'
                     ELSE 'available'
                 END
             WHERE b.bike_id = $1`,
            [rental.bike_id, stationId, rental.start_time]
        );

        // The balance can't go below zero, so a long ride takes what is left.
        // It is never empty here: a ride needs the minimum balance to start.
        const wallets = await client.query(
            'SELECT wallet_id, balance FROM wallets WHERE user_id = $1 FOR UPDATE',
            [rental.user_id]
        );
        const wallet = wallets.rows[0];
        const charge = Math.min(
            fareFor(ended.rows[0].duration_seconds),
            Number(wallet.balance)
        );

        await client.query(
            `WITH paid AS (
                 UPDATE wallets
                 SET balance = balance - $2, updated_at = NOW()
                 WHERE wallet_id = $1
                 RETURNING wallet_id, balance
             )
             INSERT INTO transactions
                 (wallet_id, rental_id, transaction_type, amount, balance_after)
             SELECT wallet_id, $3, 'charge', $2, balance
             FROM paid`,
            [wallet.wallet_id, charge, rental.rental_id]
        );

        return { userId: rental.user_id, rentalId: rental.rental_id };
    });

    return getRental(userId, rentalId);
};

// Save a GPS point sent by a bike's tracker (R-17, A-02)
const recordLocation = async (qrCode, { latitude, longitude }) => {
    const result = await pool.query(
        `INSERT INTO bike_locations (bike_id, latitude, longitude, recorded_at)
         SELECT bike_id, $2, $3, LOCALTIMESTAMP
         FROM bikes
         WHERE qr_code = $1`,
        [qrCode, latitude, longitude]
    );

    if (!result.rowCount) throw new HttpError(404, 'No bike has this code');
};

module.exports = {
    getActiveRental,
    getRentals,
    getRental,
    startRental,
    dockBike,
    recordLocation
};
