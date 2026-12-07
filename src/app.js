const express = require('express');
const cors = require('cors');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Basic test route
app.get('/', (req, res) => {
    res.json({
        message: 'Smart Bike Rental API is running!'
    });
});

module.exports = app;