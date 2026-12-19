import { api } from './api.js';
import { dateTime, details, element, money } from './format.js';
import { setupForm, showMessage } from './forms.js';

const METHODS = {
    visa: 'Visa',
    mastercard: 'Mastercard',
    instapay: 'InstaPay',
    vodafone_cash: 'Vodafone Cash'
};

const STATUSES = {
    pending: 'Waiting for payment',
    failed: 'Payment failed',
    cancelled: 'Cancelled'
};

const titleOf = (transaction) => {
    if (transaction.transaction_type === 'top_up') {
        return `Top-up with ${METHODS[transaction.payment_method]}`;
    }

    return transaction.transaction_type === 'refund' ? 'Refund' : 'Bike rental';
};

const drawTransaction = (transaction) => {
    const done = transaction.status === 'success';
    const isCharge = transaction.transaction_type === 'charge';
    const row = element('li', done ? 'entry' : 'entry entry-void');
    const text = element('div');
    const title = element(isCharge ? 'a' : 'span', 'entry-title', titleOf(transaction));

    if (isCharge) title.href = `#/receipt/${transaction.rental_id}`;

    text.append(
        title,
        details(dateTime(transaction.created_at), STATUSES[transaction.status])
    );
    row.append(
        text,
        element(
            'span',
            'entry-amount',
            `${done ? (isCharge ? '\u2212' : '+') : ''}${money(transaction.amount)}`
        )
    );

    return row;
};

export const startWallet = (root, wallet, transactions, onSessionEnded) => {
    const find = (name) => root.querySelector(`[data-${name}]`);
    const form = root.querySelector('form');
    const payment = find('payment');

    const draw = (balance, history) => {
        find('balance').textContent = money(balance);
        find('history').replaceChildren(...history.map(drawTransaction));
        find('no-history').hidden = history.length > 0;
    };

    const guard = (error) => {
        if (error.status !== 401) throw error;
        onSessionEnded();
    };

    const reload = async () => {
        const [latest, history] = await Promise.all([api.getWallet(), api.getTransactions()]);

        draw(latest.wallet.balance, history);
        return latest.wallet.balance;
    };

    const askProvider = (transaction) => {
        find('payment-text').textContent =
            `${money(transaction.amount)} with ${METHODS[transaction.payment_method]}. ` +
            "This project isn't connected to a real payment service, so choose how the payment ends.";

        payment.querySelectorAll('[data-outcome]').forEach((button) => {
            button.onclick = async () => {
                const { outcome } = button.dataset;
                const buttons = payment.querySelectorAll('button');

                buttons.forEach((item) => (item.disabled = true));

                try {
                    await api.finishTopUp(transaction.transaction_id, outcome);
                    const balance = await reload();

                    payment.hidden = true;
                    form.hidden = false;

                    if (outcome === 'success') {
                        form.reset();
                        showMessage(
                            form,
                            `${money(transaction.amount)} added. You now have ${money(balance)}.`,
                            'info'
                        );
                    } else {
                        showMessage(
                            form,
                            outcome === 'failed'
                                ? "The payment failed, so your balance didn't change. Try again or use another method."
                                : "You cancelled the payment, so your balance didn't change."
                        );
                    }

                    form.elements.amount.focus();
                } catch (error) {
                    if (error.status === 401) return onSessionEnded();
                    payment.hidden = true;
                    form.hidden = false;
                    showMessage(form, error.message);
                } finally {
                    buttons.forEach((item) => (item.disabled = false));
                }
            };
        });

        form.hidden = true;
        payment.hidden = false;
        find('payment-title').focus();
    };

    root.querySelectorAll('[data-amount]').forEach((button) => {
        button.addEventListener('click', () => {
            form.elements.amount.value = button.dataset.amount;
            form.elements.amount.dispatchEvent(new Event('input'));
        });
    });

    setupForm(
        form,
        {
            amount: (value) => {
                const amount = Number(value);

                return Number.isInteger(amount) && amount >= 10 && amount <= 5000
                    ? ''
                    : 'Enter a whole number from 10 to 5000.';
            }
        },
        async ({ amount }) => {
            try {
                askProvider(
                    await api.startTopUp(Number(amount), form.elements.payment_method.value)
                );
            } catch (error) {
                guard(error);
            }
        }
    );

    draw(wallet.balance, transactions);
};
