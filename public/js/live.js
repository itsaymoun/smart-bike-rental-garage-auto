const REFRESH_MS = 10_000;

// Reload every 10 seconds while the tab is visible
export const keepLive = (first, { load, draw, onSessionEnded, staleNote }) => {
    let last = JSON.stringify(first);
    let stopped = false;
    let timer;

    const refresh = async () => {
        clearTimeout(timer);

        if (!document.hidden) {
            try {
                const data = await load();

                if (stopped) return;

                const text = JSON.stringify(data);

                staleNote.hidden = true;
                if (text !== last) {
                    last = text;
                    draw(data);
                }
            } catch (error) {
                if (stopped) return;
                if (error.status === 401) return onSessionEnded();
                staleNote.hidden = false;
            }
        }

        clearTimeout(timer);
        timer = setTimeout(refresh, REFRESH_MS);
    };

    const onVisible = () => {
        if (!document.hidden) refresh();
    };

    draw(first);
    document.addEventListener('visibilitychange', onVisible);
    timer = setTimeout(refresh, REFRESH_MS);

    return {
        refresh,
        stop: () => {
            stopped = true;
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', onVisible);
        }
    };
};
