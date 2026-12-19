const pool = require('../config/db');

// Get every station with its live bike and dock counts (R-03, R-04, R-15).
// docked_bikes includes damaged and maintenance bikes, because they still
// take up a dock. available_bikes counts only the ones that can be rented.
const getStations = async () => {
    const result = await pool.query(
        `SELECT
            s.station_id,
            s.name,
            s.address,
            s.latitude::float AS latitude,
            s.longitude::float AS longitude,
            s.capacity,
            COUNT(b.bike_id)::int AS docked_bikes,
            COUNT(b.bike_id) FILTER (
                WHERE b.status = 'available'
            )::int AS available_bikes,
            GREATEST(s.capacity - COUNT(b.bike_id), 0)::int AS free_docks
         FROM stations s
         LEFT JOIN bikes b
            ON b.station_id = s.station_id
         GROUP BY s.station_id
         ORDER BY s.name`
    );

    return result.rows;
};

module.exports = { getStations };
