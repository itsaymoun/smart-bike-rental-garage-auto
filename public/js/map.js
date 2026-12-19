import * as L from '/vendor/leaflet/leaflet-src.esm.js';
import { api } from './api.js';
import { element, plural } from './format.js';

const REFRESH_MS = 10_000;
const NEARBY_METRES = 5_000;

const bikesText = (station) => `${plural(station.available_bikes, 'bike')} to rent`;

const docksText = (station) =>
    station.free_docks ? plural(station.free_docks, 'free dock') : 'Full, no free docks';

const distanceText = (metres) =>
    metres < 1000
        ? `${Math.round(metres / 10) * 10} m away`
        : `${(metres / 1000).toFixed(1)} km away`;

// Available bikes, then bikes out of service, then free docks
const drawDocks = (station) => {
    const rack = element('span', 'station-docks');
    const slots = Math.max(station.capacity, station.docked_bikes);

    rack.setAttribute('aria-hidden', 'true');
    rack.append(
        ...Array.from({ length: slots }, (_, index) => {
            if (index < station.available_bikes) return element('i', 'has-bike');
            return element('i', index < station.docked_bikes ? 'out-of-service' : '');
        })
    );

    return rack;
};

export const drawIcon = (station) => {
    const sign = element('span', 'sign', String(station.available_bikes));

    sign.classList.toggle('sign-empty', station.available_bikes === 0);
    if (!station.free_docks) sign.append(element('small', '', 'Full'));

    return L.divIcon({ className: 'sign-post', html: sign, iconSize: [48, 48], iconAnchor: [24, 48], popupAnchor: [0, -46] });
};

// Create a Leaflet map
export const createMap = (container) => {
    const map = L.map(container);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
    // Markers need a view first
    map.setView([30.0184, 31.7391], 14);

    return {
        map,
        // Leaflet throws if the map is removed during a zoom animation
        remove: () => setTimeout(() => map.remove(), 400)
    };
};

// Returns a cleanup function
export const startMap = (root, firstStations, onError) => {
    const find = (name) => root.querySelector(`[data-${name}]`);
    const list = find('stations');
    const shown = new Map(); // station_id -> { station, marker, row, button }

    let position = null;
    let positionMarker = null;
    let stopped = false;
    let timer;
    let watchId;

    const { map, remove } = createMap(find('map'));

    const distanceTo = (station) =>
        map.distance(position, [station.latitude, station.longitude]);

    const drawPopup = (station) => {
        const box = element('div', 'station-popup');

        box.append(
            element('strong', '', station.name),
            element('span', '', bikesText(station)),
            element('span', '', docksText(station))
        );
        return box;
    };

    const drawRow = ({ station, button }) => {
        const facts = element('span', 'station-facts');

        facts.append(element('b', '', bikesText(station)), element('span', '', docksText(station)));
        button.replaceChildren(element('span', 'station-name', station.name));

        if (position) {
            button.append(element('span', 'station-where', distanceText(distanceTo(station))));
        } else if (station.address) {
            button.append(element('span', 'station-where', station.address));
        }

        button.append(drawDocks(station), facts);
    };

    const addStation = (station) => {
        const marker = L.marker([station.latitude, station.longitude]).addTo(map);
        const row = element('li', '');
        const button = element('button', 'station');

        button.type = 'button';
        button.addEventListener('click', () => {
            map.setView(marker.getLatLng(), Math.max(map.getZoom(), 16));
            marker.openPopup();
            map.getContainer().scrollIntoView({ block: 'nearest' });
        });
        marker.bindPopup('');
        marker.on('popupopen', () => button.setAttribute('aria-current', 'true'));
        marker.on('popupclose', () => button.removeAttribute('aria-current'));
        row.append(button);
        list.append(row);

        return { marker, row, button };
    };

    const update = (stations) => {
        const ids = new Set(stations.map((station) => station.station_id));

        shown.forEach(({ marker, row }, id) => {
            if (ids.has(id)) return;
            marker.remove();
            row.remove();
            shown.delete(id);
        });

        stations.forEach((station) => {
            const old = shown.get(station.station_id);

            // Only redraw stations that changed
            if (old && JSON.stringify(old.station) === JSON.stringify(station)) return;

            const item = { ...(old ?? addStation(station)), station };

            shown.set(station.station_id, item);
            item.marker.setLatLng([station.latitude, station.longitude]);
            item.marker.setIcon(drawIcon(station));
            item.marker.setPopupContent(drawPopup(station));
            item.marker
                .getElement()
                .setAttribute('aria-label', `${station.name}: ${bikesText(station)}, ${docksText(station)}`);
            drawRow(item);
        });

        find('empty').hidden = stations.length > 0;
    };

    const fitMap = () => {
        const points = [...shown.values()].map(({ marker }) => marker.getLatLng());

        if (position && points.some((point) => map.distance(position, point) < NEARBY_METRES)) {
            points.push(position);
        }

        if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [56, 56], maxZoom: 16 });
        else map.setView([30.0184, 31.7391], 14);
    };

    const refresh = async () => {
        clearTimeout(timer);

        if (!document.hidden) {
            try {
                const stations = await api.getStations();

                if (stopped) return;
                update(stations);
                find('stale').hidden = true;
            } catch (error) {
                if (stopped) return;
                if (error.status === 401) return onError(error);
                find('stale').hidden = false;
            }
        }

        timer = setTimeout(refresh, REFRESH_MS);
    };

    const onVisible = () => {
        if (!document.hidden) refresh();
    };

    const onPosition = ({ coords }) => {
        const isFirst = !position;

        position = L.latLng(coords.latitude, coords.longitude);
        find('location').hidden = true;
        shown.forEach(drawRow);

        if (!isFirst) {
            positionMarker.setLatLng(position);
            return;
        }

        positionMarker = L.circleMarker(position, {
            radius: 9,
            color: '#17233c',
            weight: 3,
            fillColor: '#ffb81c',
            fillOpacity: 1
        })
            .bindTooltip('You are here')
            .addTo(map);

        // Nearest first
        list.append(
            ...[...shown.values()]
                .sort((a, b) => distanceTo(a.station) - distanceTo(b.station))
                .map(({ row }) => row)
        );
        fitMap();
    };

    const onNoPosition = () => {
        if (!position) find('location').hidden = false;
    };

    const locate = () => {
        if (!navigator.geolocation) return onNoPosition();

        navigator.geolocation.clearWatch(watchId);
        watchId = navigator.geolocation.watchPosition(onPosition, onNoPosition, {
            enableHighAccuracy: true,
            timeout: 15_000
        });
    };

    update(firstStations);
    fitMap();
    locate();

    find('locate').addEventListener('click', locate);
    document.addEventListener('visibilitychange', onVisible);
    timer = setTimeout(refresh, REFRESH_MS);

    return () => {
        stopped = true;
        clearTimeout(timer);
        document.removeEventListener('visibilitychange', onVisible);
        navigator.geolocation?.clearWatch(watchId);
        remove();
    };
};
