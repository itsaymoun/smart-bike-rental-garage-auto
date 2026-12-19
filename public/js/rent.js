import QrScanner from '/vendor/qr-scanner/qr-scanner.min.js';
import { api } from './api.js';
import { clock, money } from './format.js';
import { setupForm, showMessage } from './forms.js';
import { setupNotifyButton, watchTrip } from './trips.js';

const CHECK_MS = 5_000;

// Returns a cleanup function
export const startRent = (root, { rental, pricing, balance }, { onEnded, onSessionEnded }) => {
    const find = (name) => root.querySelector(`[data-${name}]`);
    const form = root.querySelector('form');

    let scanner = null;
    let unlocking = false;
    let stopped = false;
    let tick;
    let check;

    const closeCamera = () => {
        scanner?.destroy();
        scanner = null;
        find('viewfinder').hidden = true;
        find('viewfinder-off').hidden = false;
        find('camera').textContent = 'Open camera';
    };

    const showRide = (active) => {
        const { rental_id: id } = active;
        let startedAt;

        const sync = (seconds) => {
            startedAt = performance.now() - seconds * 1000;
        };

        const draw = () => {
            const seconds = Math.max(0, Math.floor((performance.now() - startedAt) / 1000));
            const minutes = Math.max(1, Math.ceil(seconds / 60));

            find('timer').textContent = clock(seconds);
            find('timer').classList.toggle('timer-long', seconds >= 3600);
            find('cost').textContent = money(pricing.unlock_fee + minutes * pricing.per_minute);
        };

        // Check if the dock ended the rental
        const checkEnded = async () => {
            if (!document.hidden) {
                try {
                    const latest = (await api.getActiveRental()).rental;

                    if (stopped) return;
                    if (latest?.rental_id !== id) return onEnded(id);
                    sync(latest.duration_seconds);
                } catch (error) {
                    if (stopped) return;
                    if (error.status === 401) return onSessionEnded();
                    // Offline, try again next time
                }
            }

            check = setTimeout(checkEnded, CHECK_MS);
        };

        closeCamera();
        find('scan').hidden = true;
        find('ride').hidden = false;
        find('bike').textContent = active.model
            ? `${active.model}, ${active.qr_code}`
            : active.qr_code;
        find('from').textContent = active.start_station;
        setupNotifyButton(find('notify'), find('notify-status'));
        watchTrip(id);

        sync(active.duration_seconds);
        draw();
        tick = setInterval(draw, 1000);
        check = setTimeout(checkEnded, CHECK_MS);
    };

    const unlock = async (code) => {
        if (unlocking) return;
        unlocking = true;
        showMessage(form, '');

        try {
            const started = await api.startRental(code);

            if (!stopped) {
                showRide(started.rental);
                find('ride-title').focus();
            }
        } catch (error) {
            if (stopped) return;
            if (error.status === 401) return onSessionEnded();

            showMessage(form, `${error.message.replace(/\.$/, '')}.`);
            find('top-up').hidden = error.status !== 402;
        } finally {
            unlocking = false;
        }
    };

    const openCamera = async () => {
        showMessage(form, '');
        find('viewfinder').hidden = false;
        find('viewfinder-off').hidden = true;
        find('camera').textContent = 'Close camera';

        const current = new QrScanner(
            root.querySelector('video'),
            ({ data }) => {
                closeCamera();
                unlock(data);
            },
            { preferredCamera: 'environment', highlightScanRegion: true }
        );

        scanner = current;

        try {
            await current.start();
        } catch {
            if (scanner !== current) return; // camera was closed meanwhile
            closeCamera();
            showMessage(
                form,
                "Can't open the camera. Allow camera access for this site, or type the code instead."
            );
        }
    };

    find('camera').addEventListener('click', () => (scanner ? closeCamera() : openCamera()));
    setupForm(form, { qr_code: (value) => (value.trim() ? '' : 'Enter the code on the bike.') }, (values) =>
        unlock(values.qr_code)
    );
    find('fee').textContent = money(pricing.unlock_fee);
    find('per-minute').textContent = money(pricing.per_minute);
    find('minimum').textContent = money(pricing.minimum_balance);
    find('balance').textContent = money(balance);

    if (rental) {
        showRide(rental);
    } else if (balance < pricing.minimum_balance) {
        showMessage(
            form,
            `You need at least ${money(pricing.minimum_balance)} to start. You have ${money(balance)}.`
        );
        find('top-up').hidden = false;
    }

    return () => {
        stopped = true;
        clearInterval(tick);
        clearTimeout(check);
        scanner?.destroy();
    };
};
