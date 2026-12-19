// Used for notifications only, no caching
self.addEventListener('notificationclick', (event) => {
    const { path } = event.notification.data;

    event.notification.close();
    event.waitUntil(
        (async () => {
            const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });

            if (!tabs.length) return self.clients.openWindow(`/#${path}`);

            tabs[0].postMessage({ open: path });
            await tabs[0].focus();
        })()
    );
});
