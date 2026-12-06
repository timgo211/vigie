// Service worker de Vigie (le plus simple possible). Il sert à deux choses :
// 1. Rendre l'appli installable et afficher une page « hors ligne »
//    au lieu de l'erreur du navigateur quand il n'y a pas de réseau.
// 2. Afficher les notifications du téléphone (sur Android, Chrome refuse
//    `new Notification()` dans la page, il faut passer par ici), y compris
//    celles envoyées par le serveur quand l'appli est fermée ("push").
//
// On ne garde PAS les données (avions, bateaux, trains) en cache :
// elles doivent toujours être fraîches.

// Changer ce nom quand on modifie la page hors ligne, pour la recharger.
const CACHE = "vigie-v2";
const FICHIERS = ["/hors-ligne.html", "/icone-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FICHIERS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  // Supprimer les anciens caches, puis prendre la main sur les onglets ouverts.
  e.waitUntil(
    caches
      .keys()
      .then((noms) => Promise.all(noms.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

// Ouverture d'une page : on essaie le réseau, et sans réseau la page hors ligne.
// Les fichiers de la page hors ligne (comme l'icône) viennent du cache s'il n'y a pas de réseau.
self.addEventListener("fetch", (e) => {
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).catch(() => caches.match("/hors-ligne.html")));
  } else if (FICHIERS.includes(new URL(e.request.url).pathname)) {
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request.url)));
  }
  // Tout le reste (données, carte) passe normalement par le réseau.
});

// Notification envoyée par le serveur (alertes appli fermée).
self.addEventListener("push", (e) => {
  let message = { titre: "Vigie", corps: "Du nouveau autour de toi.", etiquette: "vigie-rayon" };
  try {
    message = { ...message, ...e.data.json() };
  } catch {
    // Message illisible : on garde le texte par défaut.
  }
  e.waitUntil(
    self.registration.showNotification(message.titre, {
      body: message.corps,
      tag: message.etiquette,
      icon: "/icone-192.png",
    }),
  );
});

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
