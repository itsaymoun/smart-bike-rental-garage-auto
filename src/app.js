const express = require('express');
const cors = require('cors');

const app = express();
const apiRoutes = require('./routes/index.js');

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

module.exports = app;