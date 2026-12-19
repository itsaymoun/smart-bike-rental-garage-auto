const pool = require('../config/db');
const HttpError = require('../utils/httpError');
const withTransaction = require('../utils/transaction');
const stationService = require('./station.service');

const ACTIVITY_DAYS = 90;

// Compare a station with the average one (A-09)
const activityOf = (rentals, average) => {
    if (rentals > average) return 'trending';
    return rentals < average / 2 || rentals === 0 ? 'not_busy' : 'normal';
};

// Every bike with its status and where it is now (A-02, A-07, A-08, A-11).
// A docked bike is at its station. A rented one is at its last tracker point,
// or at the station it left from until the tracker sends something.
const getBikes = async () => {
    const result = await pool.query(
        `SELECT
            b.bike_id, b.qr_code, b.model, b.status,
            s.name AS station,
            COALESCE(s.latitude, l.latitude, o.latitude)::float AS latitude,
            COALESCE(s.longitude, l.longitude, o.longitude)::float AS longitude,
            u.full_name AS rider_name,
            r.start_time AS rented_at,
            f.reason AS maintenance_reason,
            f.flagged_at
         FROM bikes b
         LEFT JOIN stations s ON s.station_id = b.station_id
         LEFT JOIN rentals r ON r.bike_id = b.bike_id AND r.status = 'active'
         LEFT JOIN users u ON u.user_id = r.user_id
         LEFT JOIN stations o ON o.station_id = r.start_station_id
         LEFT JOIN maintenance_flags f
            ON f.bike_id = b.bike_id AND f.status = 'open'
         LEFT JOIN LATERAL (
            SELECT latitude, longitude
            FROM bike_locations
            WHERE bike_id = b.bike_id
              AND (r.start_time IS NULL OR recorded_at >= r.start_time)
            ORDER BY recorded_at DESC, bike_location_id DESC
            LIMIT 1
         ) l ON TRUE
         ORDER BY b.qr_code`
    );

    return result.rows;
};

// Everything the dashboard shows (A-09, A-10, A-11)
const getDashboard = async () => {
    const bikes = await getBikes();
    const stations = await stationService.getStations();
    const started = await pool.query(
        `SELECT start_station_id, COUNT(*)::int AS rentals
         FROM rentals
         WHERE start_time >= LOCALTIMESTAMP - $1 * INTERVAL '1 day'
         GROUP BY start_station_id`,
        [ACTIVITY_DAYS]
    );
    const waiting = await pool.query(
        `SELECT
            (SELECT COUNT(*) FROM reports WHERE status = 'open')::int AS open_reports,
            (SELECT COUNT(*) FROM refund_requests WHERE status = 'pending')::int AS pending_refunds`
    );

    const rentalsAt = new Map(
        started.rows.map((row) => [row.start_station_id, row.rentals])
    );
    const total = started.rows.reduce((sum, row) => sum + row.rentals, 0);
    const average = stations.length ? total / stations.length : 0;
    const count = (status) => bikes.filter((bike) => bike.status === status).length;

    return {
        fleet: {
            total: bikes.length,
            available: count('available'),
            rented: count('rented'),
            maintenance: count('maintenance'),
            damaged: count('damaged')
        },
        ...waiting.rows[0],
        activity_days: ACTIVITY_DAYS,
        bikes,
        stations: stations.map((station) => {
            const rentals = rentalsAt.get(station.station_id) ?? 0;

            return {
                ...station,
                rentals_started: rentals,
                activity: activityOf(rentals, average)
            };
        })
    };
};

const lockBike = async (client, bikeId) => {
    const found = await client.query(
        'SELECT status FROM bikes WHERE bike_id = $1 FOR UPDATE',
        [bikeId]
    );

    if (!found.rowCount) throw new HttpError(404, 'Bike not found');

    return found.rows[0];
};

// Queue a bike for repair (A-08)
const flagBike = (bikeId, adminId, reason) =>
    withTransaction(async (client) => {
        const bike = await lockBike(client, bikeId);
        const open = await client.query(
            "SELECT 1 FROM maintenance_flags WHERE bike_id = $1 AND status = 'open'",
            [bikeId]
        );

        if (open.rowCount) {
            throw new HttpError(409, 'This bike is already flagged for maintenance');
        }

        await client.query(
            'INSERT INTO maintenance_flags (bike_id, flagged_by, reason) VALUES ($1, $2, $3)',
            [bikeId, adminId, reason]
        );

        // A bike that is out on a rental goes to maintenance when it is docked
        if (bike.status !== 'rented') {
            await client.query(
                "UPDATE bikes SET status = 'maintenance' WHERE bike_id = $1",
                [bikeId]
            );
        }
    });

// Close the open flag and let riders rent the bike again
const repairBike = (bikeId) =>
    withTransaction(async (client) => {
        const bike = await lockBike(client, bikeId);
        const closed = await client.query(
            `UPDATE maintenance_flags
             SET status = 'resolved', resolved_at = NOW()
             WHERE bike_id = $1 AND status = 'open'`,
            [bikeId]
        );

        if (!closed.rowCount && bike.status !== 'damaged') {
            throw new HttpError(409, 'This bike has nothing to repair');
        }

        if (bike.status !== 'rented') {
            await client.query(
                "UPDATE bikes SET status = 'available' WHERE bike_id = $1",
                [bikeId]
            );
        }
    });

// Get the code printed on a bike
const getQrCode = async (bikeId) => {
    const result = await pool.query(
        'SELECT qr_code FROM bikes WHERE bike_id = $1',
        [bikeId]
    );

    return result.rows[0]?.qr_code;
};

module.exports = {
    getBikes,
    getDashboard,
    flagBike,
    repairBike,
    getQrCode
};
