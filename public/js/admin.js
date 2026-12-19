import * as L from '/vendor/leaflet/leaflet-src.esm.js';
import { api } from './api.js';
import { askNote, showPicture } from './dialog.js';
import { dateTime, details, element, money, plural } from './format.js';
import { keepLive } from './live.js';
import { createMap, drawIcon } from './map.js';
import { describeReport, REPORT_TYPES } from './reports.js';

const STATUSES = {
    available: 'Available',
    rented: 'Rented',
    maintenance: 'In maintenance',
    damaged: 'Damaged'
};

const ACTIVITIES = { trending: 'Trending', normal: '', not_busy: 'Not busy' };

const button = (label, onClick) => {
    const node = element('button', 'button-small', label);

    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
};

// Highlight the active filter and show the counts
const drawFilters = (root, filter, items, matches) =>
    root.querySelectorAll('[data-filter]').forEach((link) => {
        const { filter: name } = link.dataset;
        const count = items.filter((item) => matches(item, name)).length;

        link.querySelector('span')?.remove();
        link.append(element('span', '', String(count)));
        if (name === filter) link.setAttribute('aria-current', 'page');
    });

const cell = (tag, role, ...content) => {
    const node = element(tag);

    node.setAttribute('role', role);
    node.append(...content);
    return node;
};

export const startDashboard = (root, dashboard, onSessionEnded) => {
    const find = (name) => root.querySelector(`[data-${name}]`);
    const { map, remove } = createMap(find('map'));
    const layer = L.layerGroup().addTo(map);

    const drawMap = ({ stations, bikes }) => {
        layer.clearLayers();

        stations.forEach((station) =>
            L.marker([station.latitude, station.longitude], {
                icon: drawIcon(station),
                alt: station.name
            })
                .bindTooltip(
                    element(
                        'span',
                        '',
                        `${station.name}: ${plural(station.available_bikes, 'bike')} to rent, ${plural(station.free_docks, 'free dock')}`
                    ),
                    { direction: 'top', offset: [0, -44] }
                )
                .addTo(layer)
        );

        bikes
            .filter((bike) => bike.status === 'rented' && bike.latitude !== null)
            .forEach((bike) =>
                L.circleMarker([bike.latitude, bike.longitude], {
                    radius: 9,
                    color: '#17233c',
                    weight: 3,
                    fillColor: '#ffb81c',
                    fillOpacity: 1
                })
                    .bindTooltip(element('span', '', bike.qr_code.slice(-4)), {
                        permanent: true,
                        direction: 'right',
                        offset: [8, 0]
                    })
                    .addTo(layer)
            );
    };

    const draw = (data) => {
        const { fleet } = data;

        find('headline').textContent = fleet.rented
            ? `${fleet.rented} of ${plural(fleet.total, 'bike')} out on a ride`
            : 'No bikes are out right now';

        find('waiting').replaceChildren(
            ...(data.open_reports
                ? [
                      data.pending_refunds
                          ? `${plural(data.open_reports, 'open report')}, ${plural(data.pending_refunds, 'refund')} to decide. `
                          : `${plural(data.open_reports, 'open report')}. `,
                      Object.assign(element('a', '', 'Open reports'), { href: '#/reports' })
                  ]
                : ['No open reports.'])
        );

        find('fleet').replaceChildren(
            ...data.bikes.map((bike) => {
                const slot = element('i', `slot slot-${bike.status}`, bike.qr_code.slice(-4));

                slot.title = `${bike.qr_code}: ${STATUSES[bike.status]}`;
                return slot;
            })
        );
        Object.keys(STATUSES).forEach((status) => {
            find(`count-${status}`).textContent = fleet[status];
        });

        find('days').textContent = `Rentals started in the last ${data.activity_days} days.`;
        find('stations').replaceChildren(
            ...[...data.stations]
                .sort((a, b) => b.rentals_started - a.rentals_started)
                .map((station) => {
                    const row = element('li', 'entry');
                    const text = element('div');
                    const use = element('span', 'entry-amount', plural(station.rentals_started, 'rental'));

                    text.append(
                        element('span', 'entry-title', station.name),
                        details(
                            `${station.docked_bikes} of ${station.capacity} docks in use`,
                            `${station.available_bikes} to rent`
                        )
                    );

                    if (ACTIVITIES[station.activity]) {
                        use.prepend(
                            element('span', `tag tag-${station.activity}`, ACTIVITIES[station.activity]),
                            ' '
                        );
                    }

                    row.append(text, use);
                    return row;
                })
        );

        drawMap(data);
    };

    const points = [...dashboard.stations, ...dashboard.bikes.filter((bike) => bike.status === 'rented')]
        .filter((point) => point.latitude !== null)
        .map((point) => [point.latitude, point.longitude]);

    if (points.length) map.fitBounds(points, { padding: [56, 56], maxZoom: 16, animate: false });

    const live = keepLive(dashboard, {
        load: api.getDashboard,
        draw,
        onSessionEnded,
        staleNote: find('stale')
    });

    return () => {
        live.stop();
        remove();
    };
};

export const startBikes = (root, bikes, filter, onSessionEnded) => {
    const find = (name) => root.querySelector(`[data-${name}]`);

    const say = (text) => {
        find('notice').textContent = text;
        find('notice').hidden = !text;
    };

    const guarded = (action) => async () => {
        say('');

        try {
            await action();
        } catch (error) {
            if (error.status === 401) onSessionEnded();
            else say(`${error.message.replace(/\.$/, '')}.`);
        }
    };

    const flag = (bike) =>
        askNote({
            title: `Flag ${bike.qr_code} for maintenance`,
            text:
                bike.status === 'rented'
                    ? "This bike is out on a ride. It goes to maintenance as soon as it's docked."
                    : "Riders can't rent it until you mark it as repaired.",
            label: 'What is wrong with it?',
            missing: 'Describe what is wrong.',
            actions: [
                {
                    label: 'Flag for maintenance',
                    run: async (reason) => {
                        await api.flagBike(bike.bike_id, reason);
                        say(`${bike.qr_code} is flagged for maintenance.`);
                        await live.refresh();
                    }
                }
            ]
        });

    const repair = (bike) =>
        guarded(async () => {
            await api.repairBike(bike.bike_id);
            await live.refresh();
            say(`${bike.qr_code} is marked as repaired.`);
        });

    const showQr = (bike) =>
        guarded(async () => {
            const svg = await api.getQrCode(bike.bike_id);

            showPicture({
                title: bike.qr_code,
                text: 'Print this code and stick it on the bike.',
                source: `data:image/svg+xml,${encodeURIComponent(svg)}`,
                alt: `QR code for ${bike.qr_code}`
            });
        });

    const placeOf = (bike) => {
        if (bike.status === 'rented') {
            return `With ${bike.rider_name} since ${dateTime(bike.rented_at)}`;
        }

        return bike.station ?? 'Not at a station';
    };

    const drawBike = (bike) => {
        const row = cell('tr', 'row');
        const name = cell('th', 'rowheader', bike.qr_code, element('small', '', bike.model ?? ''));
        const status = element('span', `tag tag-${bike.status}`, STATUSES[bike.status]);
        const place = cell('td', 'cell', placeOf(bike));
        const actions = element('div', 'actions');

        name.scope = 'row';

        if (bike.maintenance_reason) {
            place.append(
                element(
                    'small',
                    '',
                    `Flagged ${dateTime(bike.flagged_at)}: ${bike.maintenance_reason}`
                )
            );
        }

        if (!bike.maintenance_reason) actions.append(button('Flag for maintenance', () => flag(bike)));
        if (bike.maintenance_reason || bike.status === 'damaged') {
            actions.append(button('Mark as repaired', repair(bike)));
        }
        actions.append(button('QR code', showQr(bike)));
        actions.querySelectorAll('button').forEach((item) => {
            item.setAttribute('aria-label', `${item.textContent}: ${bike.qr_code}`);
        });

        row.append(name, cell('td', 'cell', status), place, cell('td', 'cell', actions));
        return row;
    };

    // "maintenance" also lists flagged bikes that are still out on a ride
    const matches = (bike, name) =>
        name === 'all' ||
        bike.status === name ||
        (name === 'maintenance' && bike.maintenance_reason);

    const live = keepLive(bikes, {
        load: api.getBikes,
        draw: (all) => {
            const shown = all.filter((bike) => matches(bike, filter));

            drawFilters(root, filter, all, matches);

            find('bikes').replaceChildren(...shown.map(drawBike));
            find('table').hidden = shown.length === 0;
            find('empty').hidden = shown.length > 0;
        },
        onSessionEnded,
        staleNote: find('stale')
    });

    return live.stop;
};

export const startAdminReports = (root, reports, filter, onSessionEnded) => {
    const find = (name) => root.querySelector(`[data-${name}]`);

    const done = async (text) => {
        find('notice').textContent = text;
        find('notice').hidden = false;
        await live.refresh();
    };

    const answer = (report) => {
        if (report.refund_status === 'pending') {
            const amount = money(report.refund_amount);
            const decide = (decision, text) => async (note) => {
                await api.decideRefund(report.refund_request_id, decision, note);
                await done(text);
            };

            return askNote({
                title: `Refund ${amount} to ${report.rider_name}?`,
                text: `They were charged ${money(report.amount_charged)}. Approving adds ${amount} to their wallet.`,
                label: 'Note for the rider',
                missing: 'Write a note for the rider.',
                actions: [
                    { label: 'Approve refund', run: decide('approved', `Refund approved. ${amount} added to the wallet of ${report.rider_name}.`) },
                    { label: 'Reject refund', plain: true, run: decide('rejected', 'Refund rejected.') }
                ]
            });
        }

        return askNote({
            title: 'Resolve this report',
            text: `${report.rider_name} will see your note.`,
            label: 'What was done about it?',
            missing: 'Write what was done.',
            actions: [
                {
                    label: 'Resolve report',
                    run: async (note) => {
                        await api.resolveReport(report.report_id, note);
                        await done('Report resolved.');
                    }
                }
            ]
        });
    };

    const drawReport = (report) => {
        const row = element('li', 'entry entry-actions');
        const text = describeReport(report, [report.rider_name, report.rider_email]);
        const actions = element('div', 'actions');

        if (report.status === 'open') {
            const label = report.refund_status === 'pending' ? 'Decide refund' : 'Resolve';
            const open = button(label, () => answer(report));

            open.setAttribute(
                'aria-label',
                `${label}: ${REPORT_TYPES[report.report_type]} from ${report.rider_name}`
            );
            actions.append(open);

            if (report.report_type === 'damage' && report.bike_status !== 'available') {
                actions.append(Object.assign(element('a', 'button-small', 'Damaged bikes'), { href: '#/bikes/damaged' }));
            }
        }

        row.append(text, actions);
        return row;
    };

    const live = keepLive(reports, {
        load: api.getAdminReports,
        draw: (all) => {
            const matches = (report, name) => name === 'all' || report.status === 'open';
            const shown = all.filter((report) => matches(report, filter));

            drawFilters(root, filter, all, matches);

            find('reports').replaceChildren(...shown.map(drawReport));
            find('empty').hidden = shown.length > 0;
        },
        onSessionEnded,
        staleNote: find('stale')
    });

    return live.stop;
};
