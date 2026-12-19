const EARTH_RADIUS_KM = 6371;

const toRadians = (degrees) => (degrees * Math.PI) / 180;

// Distance between two GPS points in km (haversine formula)
const distanceKm = (from, to) => {
    const latitude = toRadians(to.latitude - from.latitude);
    const longitude = toRadians(to.longitude - from.longitude);
    const a =
        Math.sin(latitude / 2) ** 2 +
        Math.cos(toRadians(from.latitude)) *
            Math.cos(toRadians(to.latitude)) *
            Math.sin(longitude / 2) ** 2;

    return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
};

// Length of a route that passes through the points in order
const routeKm = (points) =>
    points
        .slice(1)
        .reduce((total, point, index) => total + distanceKm(points[index], point), 0);

module.exports = { routeKm };
