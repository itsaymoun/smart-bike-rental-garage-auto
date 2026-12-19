import { api } from './api.js';
import { duration, element, money, number } from './format.js';

const CHECK_MS = 10_000;

const notice = document.getElementById('trip-notice');

let key = null;      // localStorage key of this rider
let watched = null;  // rental in progress
let timer;
let run = 0;         // ignore requests from before a logout

const isOpen = (id) => !document.hidden && location.hash === `#/receipt/${id}`;

// Phones need a service worker for notifications
const getWorker = () => navigator.serviceWorker.register('/sw.js');

const canNotify = () => 'Notification' in window && 'serviceWorker' in navigator;

const showNotice = (id, summary) => {
    const link = element('a', '', 'See the trip summary');
    const close = element('button', 'button-plain', 'Close');
    const text = element('p', '', `Your trip has ended. ${summary} `);

    link.href = `#/receipt/${id}`;
    text.append(link);
    close.type = 'button';
    close.addEventListener('click', () => markTripSeen(id));
    notice.replaceChildren(text, close);
};

const notify = async (id, summary) => {
    if (!canNotify() || Notification.permission !== 'granted') return;

    try {
        await getWorker();
        const worker = await navigator.serviceWorker.ready;

        // The tag prevents duplicates from two tabs
        await worker.showNotification('Your trip summary is ready', {
            body: summary,
            icon: '/favicon.svg',
            tag: `trip-${id}`,
            data: { path: `/receipt/${id}` }
        });
    } catch {
    }
};

const check = async () => {
    const thisRun = run;

    clearTimeout(timer);

    try {
        const { rental: active } = await api.getActiveRental();

        if (thisRun !== run) return;

        if (watched && active?.rental_id !== watched) {
            const id = watched;
            const trip = await api.getRental(id);

            if (thisRun !== run || watched !== id) return;

            const summary =
                `${number(trip.distance_km ?? 0)} km in ${duration(trip.duration_seconds)}, ` +
                `${number(trip.calories_burnt ?? 0)} kcal burnt. You paid ${money(trip.amount_charged ?? 0)}.`;

            watched = null;

            if (isOpen(id)) {
                markTripSeen(id);
            } else {
                showNotice(id, summary);
                if (document.hidden) notify(id, summary);
            }
        }

        if (active) watchTrip(active.rental_id);
    } catch (error) {
        if (thisRun !== run) return;

        // The page handles expired sessions
        if (error.status === 401) return;
        if (error.status === 404) {
            localStorage.removeItem(key);
            watched = null;
        }
    }

    clearTimeout(timer);
    if (watched) timer = setTimeout(check, CHECK_MS);
};

// Save the rental in case the tab is closed
export const watchTrip = (id) => {
    if (!key || watched === id) return;
    watched = id;
    localStorage.setItem(key, id);
    clearTimeout(timer);
    timer = setTimeout(check, CHECK_MS);
};

// Called after login: check for an active ride or one that
// ended while the app was closed
export const startTrips = (userId) => {
    stopTrips();
    key = `last-mile-trip-${userId}`;
    watched = Number(localStorage.getItem(key)) || null;
    check();
};

export const stopTrips = () => {
    run += 1;
    clearTimeout(timer);
    key = null;
    watched = null;
    notice.replaceChildren();
};

export const markTripSeen = async (id) => {
    if (watched === id) watched = null;
    if (key && Number(localStorage.getItem(key)) === id) localStorage.removeItem(key);
    if (notice.querySelector(`[href="#/receipt/${id}"]`)) notice.replaceChildren();

    if (!canNotify()) return;

    const worker = await navigator.serviceWorker.getRegistration();
    const shown = (await worker?.getNotifications({ tag: `trip-${id}` })) ?? [];

    shown.forEach((item) => item.close());
};

// Browsers only ask for permission after a click
export const setupNotifyButton = (button, status) => {
    if (!canNotify()) return;

    const draw = () => {
        button.hidden = Notification.permission !== 'default';
        status.textContent = {
            granted: "You'll get a notification when your trip summary is ready.",
            denied: 'Notifications are blocked for this site. Your trip summary will show up in the app.'
        }[Notification.permission] ?? '';
    };

    button.addEventListener('click', async () => {
        await Notification.requestPermission();
        draw();
    });
    draw();
};

// Open the summary when the notification is clicked
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', ({ data }) => {
        if (/^\/receipt\/\d+$/.test(data?.open)) location.hash = data.open;
    });
}
