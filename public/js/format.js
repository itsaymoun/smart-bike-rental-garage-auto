const formatter = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });

export const number = (value) => formatter.format(value);

export const plural = (count, word) => `${number(count)} ${word}${count === 1 ? '' : 's'}`;

// Non-breaking space
export const money = (amount) => `${number(amount)}\u00a0EGP`;

export const dateTime = (value) =>
    new Date(value).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' });

// 754 -> "12 min 34 s", 7500 -> "2 h 5 min", 180000 -> "2 days 2 h"
export const duration = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days) return `${plural(days, 'day')} ${hours % 24} h`;
    if (hours) return `${hours} h ${minutes % 60} min`;
    if (minutes) return seconds % 60 ? `${minutes} min ${seconds % 60} s` : `${minutes} min`;
    return `${seconds} s`;
};

// 754 -> "12:34", 3754 -> "1:02:34"
export const clock = (seconds) => {
    const pad = (value) => String(value).padStart(2, '0');
    const hours = Math.floor(seconds / 3600);
    const rest = `${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;

    return hours ? `${hours}:${rest}` : rest;
};

export const details = (...facts) => {
    const line = element('span', 'entry-detail');

    line.append(...facts.filter(Boolean).map((fact) => element('span', '', fact)));
    return line;
};

export const element = (tag, className, text = '') => {
    const node = document.createElement(tag);

    if (className) node.className = className;
    node.textContent = text;
    return node;
};
