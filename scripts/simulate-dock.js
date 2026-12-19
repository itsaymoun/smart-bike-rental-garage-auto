// Plays the part of a docking station, because the project has no real docks.
// Usage: npm run dock -- <bike code> <station id>
// Example: npm run dock -- QR-BK-0001 3
require('dotenv').config();

const [qrCode, stationId] = process.argv.slice(2);

const main = async () => {
    if (!qrCode || !stationId) {
        throw new Error('Usage: npm run dock -- <bike code> <station id>');
    }

    const response = await fetch(
        `http://localhost:${process.env.PORT || 3000}/api/devices/dock`,
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-device-key': process.env.DEVICE_KEY || ''
            },
            body: JSON.stringify({ qr_code: qrCode, station_id: Number(stationId) })
        }
    );
    const data = await response.json();

    if (!response.ok) throw new Error(data.message);

    console.log(
        `${data.message}: ${data.rental.end_station}, charged ${data.rental.amount_charged} EGP`
    );
};

main().catch((error) => {
    console.error(error.cause ? `Can't reach the server: ${error.cause.message}` : error.message);
    process.exitCode = 1;
});
