import { api, session } from './api.js';
import { closeDialog } from './dialog.js';
import { dateTime, details, duration, element, money, number, plural } from './format.js';
import { rules, setupForm, setupRack, showMessage } from './forms.js';
import { startRefund, startReports } from './reports.js';
import { markTripSeen, startTrips, stopTrips } from './trips.js';
import { startWallet } from './wallet.js';

const main = document.getElementById('main');
const topbar = document.getElementById('topbar');

let user = null;
let loginNotice = '';
let reportNotice = '';
let currentRender = 0;    // ignore pages that finish loading too late
let leavePage = null;     // cleanup of the current page

const SESSION_ENDED = 'Your session ended. Log in again to continue.';

const find = (name) => main.querySelector(`[data-${name}]`);

const show = (view, title) => {
    main.replaceChildren(document.getElementById(`view-${view}`).content.cloneNode(true));
    document.title = `${title} | Last Mile`;
};

const go = (path) => {
    if (location.hash === `#${path}`) render();
    else location.hash = path;
};

const showUser = () => {
    document.body.dataset.role = user.role;
    document.getElementById('who-name').textContent = user.full_name;
    document.getElementById('who-role').textContent = user.role === 'admin' ? 'Admin' : 'Rider';
};

const logOut = (notice = '') => {
    session.end();
    stopTrips();
    user = null;
    loginNotice = notice;
    go('/login');
};

const logIn = async (email, password) => {
    const result = await api.login(email, password);

    session.start(result.token);
    user = null;
    go('/');
};

const loginPage = () => {
    show('login', 'Log in');

    const form = main.querySelector('form');

    setupForm(form, { email: rules.email, password: rules.password }, ({ email, password }) =>
        logIn(email, password)
    );

    if (loginNotice) showMessage(form, loginNotice, 'info');
    loginNotice = '';
};

const registerPage = () => {
    show('register', 'Create an account');

    const form = main.querySelector('form');

    setupRack(form.elements.national_id);
    setupForm(
        form,
        {
            full_name: rules.full_name,
            national_id: rules.national_id,
            email: rules.email,
            password: rules.new_password
        },
        async (details) => {
            await api.register(details);

            try {
                await logIn(details.email, details.password);
            } catch {
                // The account was created, so go to the login page
                loginNotice = 'Your account is ready. Log in to start.';
                go('/login');
            }
        }
    );
};

const mapPage = async (isCurrent) => {
    const [{ startMap }, stations] = await Promise.all([import('./map.js'), api.getStations()]);

    if (!isCurrent()) return;
    show('map', 'Map');
    leavePage = startMap(main, stations, () => logOut(SESSION_ENDED));
};

const nextGoal = (km) =>
    [5, 10, 25, 50, 100, 250, 500].find((goal) => goal > km) ?? (Math.floor(km / 1000) + 1) * 1000;

const ridesPage = async (isCurrent) => {
    const [stats, rentals] = await Promise.all([api.getStats(), api.getRentals()]);

    if (!isCurrent()) return;
    show('rides', 'My rides');

    const km = stats.total_distance_km;
    const active = stats.total_rentals - stats.completed_rentals;
    const goal = nextGoal(km);

    if (stats.total_rentals === 0) {
        find('headline').textContent = 'No rides yet';
        find('lead').textContent =
            'Your distance and the CO₂ you save will show up here after your first rental.';
        find('ridden').hidden = true;
    } else {
        find('headline').textContent =
            `You've ridden ${number(km)}\u00a0km in ${plural(stats.total_rentals, 'rental')}`;
        find('lead').textContent = active
            ? 'You have a bike out now. Lock it in a dock to end the rental.'
            : `${number(goal - km)} km to go until you reach ${number(goal)} km.`;
        find('road').style.setProperty('--progress', `${(km / goal) * 100}%`);
        find('road').setAttribute('aria-label', `${number(km)} of ${number(goal)} km`);
        find('goal').textContent = `${number(goal)} km`;
    }

    find('total').textContent = number(stats.total_rentals);
    find('completed').textContent = number(stats.completed_rentals);
    find('co2').textContent = `${number(stats.total_co2_saved_kg)} kg`;

    find('past').hidden = rentals.length === 0;
    find('rentals').append(
        ...rentals.map((rental) => {
            const row = element('li', 'entry');
            const text = element('div');
            const link = element(
                'a',
                'entry-title',
                `${rental.start_station} to ${rental.end_station}`
            );

            link.href = `#/receipt/${rental.rental_id}`;
            text.append(
                link,
                details(
                    dateTime(rental.start_time),
                    `${number(rental.distance_km ?? 0)} km`,
                    duration(rental.duration_seconds)
                )
            );
            row.append(text, element('span', 'entry-amount', money(rental.amount_charged ?? 0)));
            return row;
        })
    );
};

const rentPage = async (isCurrent) => {
    const [{ startRent }, active, { wallet }] = await Promise.all([
        import('./rent.js'),
        api.getActiveRental(),
        api.getWallet()
    ]);

    if (!isCurrent()) return;
    show('rent', 'Rent');
    leavePage = startRent(
        main,
        { ...active, balance: wallet.balance },
        {
            onEnded: (id) => go(`/receipt/${id}`),
            onSessionEnded: () => logOut(SESSION_ENDED)
        }
    );
};

const walletPage = async (isCurrent) => {
    const [{ wallet }, transactions] = await Promise.all([api.getWallet(), api.getTransactions()]);

    if (!isCurrent()) return;
    show('wallet', 'Wallet');
    startWallet(main, wallet, transactions, () => logOut(SESSION_ENDED));
};

const receiptPage = async (isCurrent, id) => {
    const rental = await api.getRental(id);

    if (!isCurrent()) return;
    if (rental.status === 'active') return go('/rent');
    show('receipt', 'Receipt');
    markTripSeen(rental.rental_id);

    const co2 = `${number(rental.co2_saved_g ?? 0)} g`;

    find('from').textContent = rental.start_station;
    find('started').textContent = dateTime(rental.start_time);
    find('to').textContent = rental.end_station;
    find('ended').textContent = dateTime(rental.end_time);
    find('charged').textContent = money(rental.amount_charged ?? 0);
    find('left').textContent = rental.balance_after === null ? 'Not recorded' : money(rental.balance_after);
    find('duration').textContent = duration(rental.duration_seconds);
    find('distance').textContent = `${number(rental.distance_km ?? 0)} km`;
    find('calories').textContent = `${number(rental.calories_burnt ?? 0)} kcal`;
    find('saved').textContent = co2;
    find('car').textContent = `A car would have emitted about ${co2} of CO₂ on the same trip.`;

    find('refund').href = `#/reports/${rental.rental_id}`;

    if (rental.balance_after === 0 && rental.fare > rental.amount_charged) {
        find('short').hidden = false;
        find('short').textContent =
            `This ride cost ${money(rental.fare)}. Your wallet didn't cover it, so you paid what was left.`;
    }
};

// Without an id: report a bike. With a rental id: ask for a refund.
const reportsPage = async (isCurrent, rentalId) => {
    if (rentalId) {
        const rental = await api.getRental(rentalId);

        if (!isCurrent()) return;
        if (rental.status === 'active') return go('/rent');
        show('refund', 'Ask for a refund');
        startRefund(main, rental, {
            onSent: () => {
                reportNotice = 'Refund request sent. You can follow it on this page.';
                go('/reports');
            },
            onSessionEnded: () => logOut(SESSION_ENDED)
        });
        return;
    }

    const [reports, { rental }] = await Promise.all([api.getReports(), api.getActiveRental()]);

    if (!isCurrent()) return;
    show('reports', 'Reports');
    startReports(main, { reports, rental, notice: reportNotice }, () => logOut(SESSION_ENDED));
    reportNotice = '';
};

const dashboardPage = async (isCurrent) => {
    const [{ startDashboard }, dashboard] = await Promise.all([import('./admin.js'), api.getDashboard()]);

    if (!isCurrent()) return;
    show('dashboard', 'Dashboard');
    leavePage = startDashboard(main, dashboard, () => logOut(SESSION_ENDED));
};

const bikesPage = async (isCurrent, filter = 'all') => {
    const [{ startBikes }, bikes] = await Promise.all([import('./admin.js'), api.getBikes()]);

    if (!isCurrent()) return;
    show('bikes', 'Bikes');
    leavePage = startBikes(main, bikes, filter, () => logOut(SESSION_ENDED));
};

const adminReportsPage = async (isCurrent, filter = 'open') => {
    const [{ startAdminReports }, reports] = await Promise.all([
        import('./admin.js'),
        api.getAdminReports()
    ]);

    if (!isCurrent()) return;
    show('admin-reports', 'Reports');
    leavePage = startAdminReports(main, reports, filter, () => logOut(SESSION_ENDED));
};

const saveProfile = async (form, values, fill) => {
    const changes = {};

    if (values.full_name.trim() !== user.full_name) changes.full_name = values.full_name;
    if (values.email.trim().toLowerCase() !== user.email) changes.email = values.email;

    if (!Object.keys(changes).length) {
        showMessage(form, 'Nothing to save. Your details are the same.', 'info');
        return;
    }

    try {
        user = await api.updateProfile(changes);
    } catch (error) {
        if (error.status !== 401) throw error;
        logOut(SESSION_ENDED);
        return;
    }

    fill();
    showUser();
    showMessage(form, 'Changes saved.', 'info');
};

const accountPage = () => {
    show('account', 'Account');

    const form = main.querySelector('form');
    const fill = () => {
        form.elements.full_name.value = user.full_name;
        form.elements.email.value = user.email;
    };

    fill();
    setupForm(form, { full_name: rules.full_name, email: rules.email }, (values) =>
        saveProfile(form, values, fill)
    );

    find('role').textContent = user.role === 'admin' ? 'Admin' : 'Rider';
    find('since').textContent = new Date(user.created_at).toLocaleDateString('en', { dateStyle: 'long' });
    find('id-row').hidden = !user.national_id;

    if (user.national_id) {
        const reveal = find('reveal');
        let visible = false;

        const draw = () => {
            find('national-id').textContent = visible
                ? user.national_id
                : `••••••••••${user.national_id.slice(-4)}`;
            reveal.textContent = visible ? 'Hide' : 'Show';
            reveal.setAttribute('aria-label', `${reveal.textContent} national ID`);
        };

        reveal.addEventListener('click', () => {
            visible = !visible;
            draw();
        });
        draw();
    }
};

const problemPage = (message) => {
    show('problem', 'Problem');
    find('problem').textContent = message;
    find('retry').addEventListener('click', render);
};

async function render() {
    const thisRender = ++currentRender;
    const isCurrent = () => thisRender === currentRender;
    const path = location.hash.slice(1) || '/';

    closeDialog();
    leavePage?.();
    leavePage = null;

    if (!session.token) {
        topbar.hidden = true;
        delete document.body.dataset.role;

        if (path === '/register') registerPage();
        else if (path === '/login') loginPage();
        else return location.replace('#/login');

        return main.focus();
    }

    try {
        const profile = user ?? (await api.getProfile());

        if (!isCurrent()) return;

        const isFirstPage = !user;

        user = profile;
        if (isFirstPage && user.role === 'rider') startTrips(user.user_id);

        // Only riders have a wallet and rentals
        const isRider = user.role === 'rider';
        const [, page, id] = path.split('/');
        const pages = {
            account: accountPage,
            ...(isRider
                ? {
                      map: mapPage,
                      rent: rentPage,
                      wallet: walletPage,
                      rides: ridesPage,
                      receipt: receiptPage,
                      reports: reportsPage
                  }
                : {
                      dashboard: dashboardPage,
                      bikes: bikesPage,
                      reports: adminReportsPage
                  })
        };

        if (!Object.hasOwn(pages, page)) {
            if (!isRider) return location.replace('#/dashboard');

            // Riders with a bike out go straight to their timer (R-05)
            const { rental } = await api.getActiveRental();

            if (isCurrent()) location.replace(rental ? '#/rent' : '#/map');
            return;
        }

        topbar.hidden = false;
        showUser();
        topbar.querySelectorAll('[data-role]').forEach((link) => {
            link.hidden = link.dataset.role !== user.role;
        });

        const isRidePage = page === 'receipt' || (isRider && page === 'reports');

        topbar.querySelectorAll('[data-nav]').forEach((link) => {
            if (link.dataset.nav === (isRidePage ? 'rides' : page)) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        });

        await pages[page](isCurrent, id);
    } catch (error) {
        if (!isCurrent()) return;

        // 404: the account no longer exists
        if (error.status === 401 || (error.status === 404 && !user)) {
            return logOut(SESSION_ENDED);
        }

        problemPage(error.message);
    }

    if (isCurrent()) {
        // focus() would scroll past the top bar
        main.focus({ preventScroll: true });
        window.scrollTo(0, 0);
    }
}

// "#main" would be treated as a route
document.querySelector('.skip-link').addEventListener('click', (event) => {
    event.preventDefault();
    main.focus();
});
document.getElementById('logout').addEventListener('click', () => logOut());
window.addEventListener('hashchange', render);
render();
