const express = require('express');
const cors = require('cors');

const app = express();
const apiRoutes = require('./routes/index.js');
const errorHandler = require('./middleware/errorHandler');

app.use(cors());
app.use(express.json());

// Main API routes
app.use('/api', apiRoutes);

// Basic test route
app.get('/', (req, res) => {
    res.json({
        message: 'Smart Bike Rental API is running!'
    });
});

// Central error handler (must be last)
app.use(errorHandler);

module.exports = app;