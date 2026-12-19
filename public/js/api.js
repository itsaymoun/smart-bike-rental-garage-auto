const TOKEN_KEY = 'last-mile-token';

// sessionStorage, so closing the tab logs the user out
export const session = {
    get token() {
        return sessionStorage.getItem(TOKEN_KEY);
    },
    start(token) {
        sessionStorage.setItem(TOKEN_KEY, token);
    },
    end() {
        sessionStorage.removeItem(TOKEN_KEY);
    }
};

export class ApiError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

const request = async (method, path, body) => {
    const headers = {};

    if (body) headers['Content-Type'] = 'application/json';
    if (session.token) headers.Authorization = `Bearer ${session.token}`;

    let response;

    try {
        response = await fetch(`/api${path}`, {
            method,
            headers,
            body: body && JSON.stringify(body)
        });
    } catch {
        throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
    }

    const isJson = response.headers.get('Content-Type')?.includes('json');
    const data = await (isJson ? response.json() : response.text()).catch(() => ({}));

    if (!response.ok) {
        throw new ApiError(
            response.status,
            response.status >= 500 || !data.message
                ? 'Something went wrong on the server. Try again in a moment.'
                : data.message
        );
    }

    return data;
};

export const api = {
    register: (details) => request('POST', '/auth/register', details),
    login: (email, password) => request('POST', '/auth/login', { email, password }),
    getProfile: async () => (await request('GET', '/users/me')).user,
    updateProfile: async (changes) => (await request('PATCH', '/users/me', changes)).user,
    getStations: async () => (await request('GET', '/stations')).stations,
    getWallet: () => request('GET', '/wallet'),
    getTransactions: async () => (await request('GET', '/wallet/transactions')).transactions,
    startTopUp: async (amount, method) =>
        (await request('POST', '/wallet/top-ups', { amount, payment_method: method })).transaction,
    finishTopUp: (id, outcome) => request('POST', `/wallet/top-ups/${id}/simulate`, { outcome }),
    startRental: (code) => request('POST', '/rentals', { qr_code: code }),
    getActiveRental: () => request('GET', '/rentals/active'),
    getRentals: async () => (await request('GET', '/rentals')).rentals,
    getRental: async (id) => (await request('GET', `/rentals/${id}`)).rental,
    getReports: async () => (await request('GET', '/reports')).reports,
    sendReport: (report) => request('POST', '/reports', report),
    getDashboard: () => request('GET', '/admin/dashboard'),
    getBikes: async () => (await request('GET', '/admin/bikes')).bikes,
    getQrCode: (id) => request('GET', `/admin/bikes/${id}/qr`),
    flagBike: (id, reason) => request('POST', `/admin/bikes/${id}/flag`, { reason }),
    repairBike: (id) => request('POST', `/admin/bikes/${id}/repair`),
    getAdminReports: async () => (await request('GET', '/admin/reports')).reports,
    resolveReport: (id, note) => request('POST', `/admin/reports/${id}/resolve`, { note }),
    decideRefund: (id, decision, note) =>
        request('POST', `/admin/refunds/${id}/decision`, { decision, note }),
    getStats: async () => (await request('GET', '/users/me/stats')).stats
};
