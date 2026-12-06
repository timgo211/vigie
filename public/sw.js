// Service worker de Vigie (le plus simple possible).
// Il sert seulement à afficher les notifications du téléphone :
// sur Android, Chrome refuse `new Notification()` dans la page,
// il faut passer par un service worker.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

// Toucher une notification : rouvrir (ou ramener devant) l'onglet de Vigie.
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((onglets) => {
      if (onglets.length > 0) return onglets[0].focus();
      return self.clients.openWindow("/");
    }),
  );
});
