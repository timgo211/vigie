// Service worker de Vigie (le plus simple possible). Il sert à deux choses :
// 1. Rendre l'appli installable et afficher une page « hors ligne »
//    au lieu de l'erreur du navigateur quand il n'y a pas de réseau.
// 2. Afficher les notifications du téléphone (sur Android, Chrome refuse
//    `new Notification()` dans la page, il faut passer par ici), y compris
//    celles envoyées par le serveur quand l'appli est fermée ("push").
//
// 3. Démarrer vite : le serveur gratuit (Render) s'endort et met ~30 s à se
//    réveiller. La page d'accueil et les fichiers de l'appli (/_next/static,
//    qui ne changent jamais de contenu) sont gardés : la carte s'affiche tout
//    de suite, pendant que le serveur se réveille pour les données.
//
// On ne garde PAS les données (avions, bateaux, trains) en cache :
// elles doivent toujours être fraîches.

// Changer ce nom quand on modifie la page hors ligne, pour la recharger.
const CACHE = "vigie-v5";
// Page d'accueil et fichiers de l'appli (gardés entre deux versions du cache hors ligne).
const CACHE_APPLI = "vigie-appli-v1";
/** Au-delà, la page gardée est trop vieille : on attend le réseau. */
const AGE_MAX_PAGE_MS = 7 * 24 * 3_600_000;
// Historique des alertes reçues appli fermée (lu par lib/historique.ts).
const CACHE_HISTORIQUE = "vigie-historique";
const ADRESSE_HISTORIQUE = "/historique-push.json";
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
      .then((noms) => Promise.all(noms.filter((n) => ![CACHE, CACHE_HISTORIQUE, CACHE_APPLI].includes(n)).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

// Ouverture de la page d'accueil : on demande d'abord la DERNIÈRE version au
// serveur. S'il ne répond pas en 4 s (il se réveille, ou pas de réseau), on
// affiche la version gardée, et la nouvelle arrivera pour la prochaine fois.
// (Avant, la version gardée passait toujours en premier : après une mise à
// jour, l'ancienne appli restait affichée.)
async function pageAccueil(requete) {
  const cache = await caches.open(CACHE_APPLI);
  const reseau = fetch(requete).then(async (reponse) => {
    if (reponse.ok) {
      const copie = new Response(await reponse.clone().blob(), { headers: { ...Object.fromEntries(reponse.headers), "x-vigie-garde": String(Date.now()) } });
      await cache.put("/", copie);
    }
    return reponse;
  });
  const gardee = await cache.match("/");
  const age = gardee ? Date.now() - Number(gardee.headers.get("x-vigie-garde") || 0) : Infinity;
  if (!gardee || age > AGE_MAX_PAGE_MS) return reseau.catch(async () => gardee || (await caches.match("/hors-ligne.html")));
  const delai = new Promise((ok) => setTimeout(() => ok(null), 4000));
  const premiere = await Promise.race([reseau.then((r) => (r.ok ? r : null)).catch(() => null), delai]);
  if (premiere) return premiere;
  reseau.catch(() => {}); // mise à jour en arrière-plan
  return gardee;
}

// Fichiers de l'appli : leur nom change à chaque version, on peut les garder pour toujours.
async function fichierAppli(requete) {
  const cache = await caches.open(CACHE_APPLI);
  const garde = await cache.match(requete);
  if (garde) return garde;
  const reponse = await fetch(requete);
  if (reponse.ok) cache.put(requete, reponse.clone()).then(() => nettoyer(cache)).catch(() => {});
  return reponse;
}

// Les anciennes versions s'accumulent : au-delà de 400 fichiers, on retire les plus anciens.
async function nettoyer(cache) {
  const cles = await cache.keys();
  if (cles.length <= 400) return;
  await Promise.all(cles.slice(0, cles.length - 300).filter((r) => new URL(r.url).pathname !== "/").map((r) => cache.delete(r)));
}

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  if (e.request.mode === "navigate" && url.pathname === "/" && !url.search) {
    e.respondWith(pageAccueil(e.request));
  } else if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).catch(() => caches.match("/hors-ligne.html")));
  } else if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/textures/")) {
    e.respondWith(fichierAppli(e.request));
  } else if (FICHIERS.includes(url.pathname)) {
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
    Promise.all([
      self.registration.showNotification(message.titre, {
        body: message.corps,
        tag: message.etiquette,
        icon: "/icone-192.png",
      }),
      noterDansHistorique(message.titre, message.corps),
    ]),
  );
});

// Ajoute l'alerte à l'historique (50 dernières), sans jamais bloquer la notification.
async function noterDansHistorique(titre, corps) {
  try {
    const cache = await caches.open(CACHE_HISTORIQUE);
    const ancienne = await cache.match(ADRESSE_HISTORIQUE);
    const liste = ancienne ? await ancienne.json() : [];
    liste.unshift({ titre, corps, date: Date.now() });
    await cache.put(ADRESSE_HISTORIQUE, new Response(JSON.stringify(liste.slice(0, 50)), {
      headers: { "Content-Type": "application/json" },
    }));
  } catch {
    // Pas grave : l'historique sera simplement incomplet.
  }
}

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
