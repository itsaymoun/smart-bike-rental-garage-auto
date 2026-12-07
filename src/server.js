require('dotenv').config();

const app = require('./app');
const pool = require('./config/db');

const PORT = process.env.PORT || 3000;

// Check database connection before starting the server
pool.query('SELECT NOW()')
    .then(() => {
        console.log('Database connected successfully!');

        app.listen(PORT, () => {
            console.log(`Smart Bike Rental API running on port ${PORT}`);
        });
    })
    .catch((err) => {
        console.error('Database connection failed:', err.message);
        process.exit(1);
    });