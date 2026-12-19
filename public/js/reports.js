import { api } from './api.js';
import { dateTime, details, element, money } from './format.js';
import { setupForm, showMessage } from './forms.js';

export const REPORT_TYPES = {
    damage: 'Damaged bike',
    problem: 'Problem during a ride',
    special_case: 'Refund request'
};

const REFUNDS = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' };

const description = (value) => (value.trim() ? '' : 'Describe what happened.');

// Used in the rider and admin lists
export const describeReport = (report, from = []) => {
    const text = element('div');
    const title = element('span', 'entry-title', REPORT_TYPES[report.report_type]);
    const isRefund = Boolean(report.refund_status);
    const status = isRefund
        ? REFUNDS[report.refund_status]
        : report.status === 'open'
          ? 'Open'
          : 'Resolved';

    title.append(' ', element('span', `tag tag-${status.toLowerCase()}`, status));
    text.append(
        title,
        details(
            dateTime(report.created_at),
            report.qr_code,
            isRefund && `${money(report.refund_amount)} of ${money(report.amount_charged ?? 0)}`,
            ...from
        ),
        element('p', 'entry-text', report.description)
    );

    // Only link to http(s) addresses
    if (/^https?:\/\//i.test(report.proof_url ?? '')) {
        const link = element('a', '', 'See proof');

        link.href = report.proof_url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        text.append(link);
    }

    if (report.resolution_note) {
        text.append(element('p', 'entry-note', `Answer: ${report.resolution_note}`));
    }

    return text;
};

export const startReports = (root, { reports, rental, notice }, onSessionEnded) => {
    const find = (name) => root.querySelector(`[data-${name}]`);
    const form = root.querySelector('form');

    const draw = (all) => {
        find('reports').replaceChildren(
            ...all.map((report) => {
                const row = element('li', 'entry');

                row.append(describeReport(report));
                return row;
            })
        );
        find('empty').hidden = all.length > 0;
    };

    draw(reports);
    if (notice) showMessage(form, notice, 'info');
    if (rental) form.elements.qr_code.value = rental.qr_code;

    setupForm(
        form,
        { qr_code: (value) => (value.trim() ? '' : 'Enter the code on the bike.'), description },
        async (values) => {
            try {
                await api.sendReport({ ...values, report_type: form.elements.report_type.value });
                form.reset();
                showMessage(form, 'Report sent. You can follow it on this page.', 'info');
                draw(await api.getReports());
            } catch (error) {
                if (error.status !== 401) throw error;
                onSessionEnded();
            }
        }
    );
};

export const startRefund = (root, rental, { onSent, onSessionEnded }) => {
    const form = root.querySelector('form');
    const charged = rental.amount_charged ?? 0;

    root.querySelector('[data-trip]').textContent =
        `${rental.start_station} to ${rental.end_station}, ${dateTime(rental.end_time)}. You were charged ${money(charged)}.`;
    form.elements.amount.value = charged;

    setupForm(
        form,
        {
            amount: (value) => {
                const isAmount = /^\d+(\.\d{1,2})?$/.test(value.trim());

                return isAmount && Number(value) > 0 && Number(value) <= charged
                    ? ''
                    : `Enter an amount up to ${money(charged)}.`;
            },
            description,
            proof_url: (value) =>
                !value.trim() || /^https?:\/\/\S+$/i.test(value.trim())
                    ? ''
                    : 'Enter a link that starts with https://, or leave this empty.'
        },
        async (values) => {
            try {
                await api.sendReport({
                    ...values,
                    amount: Number(values.amount),
                    report_type: 'special_case',
                    rental_id: rental.rental_id
                });
                onSent();
            } catch (error) {
                if (error.status !== 401) throw error;
                onSessionEnded();
            }
        }
    );
};
