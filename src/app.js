const path = require('path');
const express = require('express');
const cors = require('cors');

const app = express();
const apiRoutes = require('./routes/index.js');
const errorHandler = require('./middleware/errorHandler');

app.use(cors());
app.use(express.json());

// Main API routes
app.use('/api', apiRoutes);

// Frontend libraries, served from node_modules
app.use(
    '/vendor/leaflet',
    express.static(path.dirname(require.resolve('leaflet/dist/leaflet.css')))
);
app.use(
    '/vendor/qr-scanner',
    express.static(path.dirname(require.resolve('qr-scanner/package.json')))
);

// Frontend
app.use(express.static(path.join(__dirname, '../public')));

// Unknown routes
app.use((req, res) => {
    res.status(404).json({
        message: 'Route not found'
    });
});

// Central error handler (must be last)
app.use(errorHandler);

module.exports = app;