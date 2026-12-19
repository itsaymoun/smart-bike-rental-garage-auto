const { Pool, defaults, types } = require('pg');

// The TIMESTAMP columns have no time zone, so always write and read them as UTC.
// Otherwise every time is wrong when the database and the server use different zones.
defaults.parseInputDatesAsUTC = true;
types.setTypeParser(types.builtins.TIMESTAMP, (value) => new Date(`${value.replace(' ', 'T')}Z`));

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    options: '-c TimeZone=UTC'
});

// Without this, the server stops when the database restarts.
// The pool opens a new connection for the next query.
pool.on('error', (error) => {
    console.error('Database connection lost:', error.message);
});

module.exports = pool;
