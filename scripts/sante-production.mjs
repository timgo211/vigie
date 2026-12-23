// Bilan de santé du site en ligne : vitesse des réponses, démarrage à froid, sources.
//
//   node scripts/sante-production.mjs            → https://vigie-nqs0.onrender.com
//   VIGIE_URL=http://localhost:3005 node scripts/sante-production.mjs
//
// Ce que ça mesure :
//   1. Le premier appel (démarrage à froid : Render endort le serveur gratuit après 15 min).
//   2. Chaque route de l'API, deux fois de suite : la 2e montre l'effet du cache serveur.
//   3. Les sources extérieures appelées directement (adsb.fi, adsb.lol, airplanes.live, OpenSky, Open Waters,
//      Transitous, METAR, NOAA), pour savoir qui est en panne et si les secours répondent.
//   4. La page dans un Chrome de téléphone (si CHROME est donné) : premier affichage, poids
//      téléchargé, temps avant les premiers avions.
// Les résultats sortent en lignes « ::notice:: » (lisibles dans GitHub Actions) et en JSON.
// Le script échoue seulement si le site lui-même ne répond pas.

const URL_SITE = (process.env.VIGIE_URL || "https://vigie-nqs0.onrender.com").replace(/\/$/, "");
const CHROME = process.env.CHROME;
const UA = { "User-Agent": "Vigie-sante/1.0 (+https://github.com/timgo211/vigie)" };

const resultats = { site: URL_SITE, date: new Date().toISOString(), routes: [], sources: [] };
// GitHub n'affiche que 10 notes par étape : on regroupe les lignes par partie.
const lignes = [];
const note = (texte) => { lignes.push(texte); console.log(texte); };
const publier = (titre) => { if (lignes.length) console.log(`::notice title=${titre}::${lignes.join(" | ")}`); lignes.length = 0; };

/** Un appel chronométré : statut, temps jusqu'à la réponse complète, taille. */
async function chrono(url, options = {}) {
  const debut = performance.now();
  try {
    const r = await fetch(url, { ...options, headers: { ...UA, ...(options.headers || {}) }, signal: AbortSignal.timeout(options.delai ?? 60_000) });
    const corps = await r.arrayBuffer();
    return { statut: r.status, ms: Math.round(performance.now() - debut), octets: corps.byteLength, corps, cors: r.headers.get("access-control-allow-origin") };
  } catch (e) {
    return { statut: 0, ms: Math.round(performance.now() - debut), octets: 0, erreur: e instanceof Error ? e.message : String(e) };
  }
}

// --- 1. Démarrage à froid ---
const froid = await chrono(`${URL_SITE}/api/etat`, { delai: 120_000 });
resultats.premierAppel = { statut: froid.statut, ms: froid.ms };
note(`Premier appel (réveil possible) : ${froid.statut} en ${froid.ms} ms`);
if (froid.statut !== 200) {
  console.error(`Le site ne répond pas (${froid.statut} ${froid.erreur ?? ""}).`);
  process.exit(1);
}

publier("Réveil");

// --- 2. Routes de l'API (Paris, comme un téléphone qui ouvre la carte) ---
const ZONE = "latMin=48.600&latMax=49.100&lonMin=1.900&lonMax=2.800";
const ROUTES = [
  ["page d'accueil", "/"],
  ["avions", "/api/aircraft?lat=48.8&lon=2.3&dist=60"],
  ["bateaux", `/api/vessels?latMin=43.000&latMax=43.600&lonMin=4.800&lonMax=5.600`],
  ["trains du monde (Paris, zoom 10)", `/api/trains-monde?${ZONE}&zoom=10`],
  ["trains du monde (France entière, zoom 6)", "/api/trains-monde?latMin=42.000&latMax=51.000&lonMin=-5.000&lonMax=8.000&zoom=6"],
  ["bateaux (vue large)", "/api/vessels?latMin=42.000&latMax=51.000&lonMin=-5.000&lonMax=8.000"],
  ["trains France (gare)", "/api/trains?uic=87686006"],
  ["METAR", "/api/metar?icao=LFPG"],
  ["radio des tours (LiveATC)", "/api/liveatc?icao=LFPG&lat=49.01&lon=2.55"],
  ["météo de l'espace", "/api/meteo-espace"],
  ["satellites", "/api/satellites?groupe=stations"],
  ["lancements", "/api/lancements"],
  ["état des sources", "/api/etat"],
];
for (const [nom, chemin] of ROUTES) {
  const a = await chrono(URL_SITE + chemin, { headers: { "Accept-Encoding": "gzip, br" } });
  const b = await chrono(URL_SITE + chemin, { headers: { "Accept-Encoding": "gzip, br" } });
  let detail = "";
  try {
    const json = JSON.parse(new TextDecoder().decode(b.corps));
    for (const cle of ["avions", "bateaux", "segments", "departs", "elements", "lancements"]) if (Array.isArray(json[cle])) detail = `${json[cle].length} ${cle}`;
    if (json.erreur) detail = `erreur : ${json.erreur}`;
  } catch { /* page HTML */ }
  resultats.routes.push({ nom, chemin, statut: b.statut, ms1: a.ms, ms2: b.ms, octets: b.octets, detail });
  note(`${nom} : ${a.statut}/${b.statut}, ${a.ms} ms puis ${b.ms} ms, ${Math.round(b.octets / 1024)} Ko ${detail}`);
}

// L'état des sources vu par le serveur (voyants de panne).
try {
  const etat = JSON.parse(new TextDecoder().decode((await chrono(`${URL_SITE}/api/etat`)).corps));
  resultats.etat = etat;
  const liste = Array.isArray(etat.sources) ? etat.sources : Object.entries(etat).map(([id, e]) => ({ id, ...e }));
  note(`Voyants : ${liste.map((s) => `${s.id ?? s.nom}=${s.etat ?? "?"}${s.detail ? ` (${s.detail})` : ""}`).join(", ")}`);
} catch { /* format inattendu */ }

publier("Routes");

// --- 3. Sources extérieures, appelées directement ---
const SOURCES = [
  ["adsb.fi", "https://opendata.adsb.fi/api/v3/lat/48.8/lon/2.3/dist/30"],
  ["adsb.lol (secours)", "https://api.adsb.lol/v2/lat/48.8/lon/2.3/dist/30"],
  ["airplanes.live (secours)", "https://api.airplanes.live/v2/point/48.8/2.3/30"],
  ["OpenSky (dernier secours)", "https://opensky-network.org/api/states/all?lamin=48.5&lomin=2.0&lamax=49.0&lomax=2.6"],
  ["Open Waters", "https://ais.openwaters.io/v1/vessels?bbox=43.0,4.8,43.6,5.6"],
  ["Transitous", `https://api.transitous.org/api/v6/map/trips?zoom=10&precision=4&min=48.6,1.9&max=49.1,2.8&startTime=${new Date().toISOString()}&endTime=${new Date(Date.now() + 180_000).toISOString()}`],
  ["METAR (aviationweather)", "https://aviationweather.gov/api/data/metar?ids=LFPG&format=json"],
  ["Catalogue LiveATC", "https://raw.githubusercontent.com/WhiskeyTuesday/omarchy-liveatc-feeds/main/stations.json"],
  ["NOAA SWPC", "https://services.swpc.noaa.gov/json/planetary_k_index_1m.json"],
];
for (const [nom, url] of SOURCES) {
  const r = await chrono(url, { delai: 15_000, headers: { Origin: URL_SITE } });
  const extrait = r.statut && r.statut !== 200 ? new TextDecoder().decode(r.corps).slice(0, 120).replace(/\s+/g, " ") : "";
  resultats.sources.push({ nom, statut: r.statut, ms: r.ms, octets: r.octets, erreur: r.erreur, extrait });
  note(`${nom} : ${r.statut || r.erreur} en ${r.ms} ms (${Math.round(r.octets / 1024)} Ko, navigateur ${r.cors ? "autorisé" : "bloqué"})${extrait ? " « " + extrait + " »" : ""}`);
}

publier("Sources");

// --- 4. La page dans un Chrome de téléphone ---
if (CHROME) {
  const { chromium, devices } = await import("playwright-core");
  const navigateur = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
  for (const passage of ["premier", "retour"]) {
    // « retour » : même contexte, donc le cache du navigateur est rempli (deuxième visite).
    const contexte = passage === "premier"
      ? await navigateur.newContext({ ...devices["Pixel 7"], deviceScaleFactor: 1 })
      : resultats._contexte;
    resultats._contexte = contexte;
    const page = await contexte.newPage();
    const erreurs = [];
    page.on("pageerror", (e) => erreurs.push(e.message));
    const cdp = await contexte.newCDPSession(page);
    await cdp.send("Network.enable");
    let octets = 0, requetes = 0;
    const hotes = new Map(), parHote = {};
    cdp.on("Network.responseReceived", (e) => {
      const u = new URL(e.response.url);
      hotes.set(e.requestId, u.origin === URL_SITE ? u.pathname.split("/").slice(0, 3).join("/") : u.hostname);
    });
    cdp.on("Network.loadingFinished", (e) => {
      octets += e.encodedDataLength; requetes++;
      const h = hotes.get(e.requestId) ?? "?";
      parHote[h] = (parHote[h] ?? 0) + e.encodedDataLength;
    });
    const debut = Date.now();
    // Adresse nue « / » : c'est celle de l'appli installée (et celle que le service worker garde).
    await page.goto(URL_SITE + "/", { timeout: 90_000 });
    const avions = await page.waitForResponse((r) => r.url().includes("/api/aircraft") && r.ok(), { timeout: 60_000 }).then(() => Date.now() - debut).catch(() => -1);
    await page.waitForTimeout(8000);
    const mesures = await page.evaluate(() => {
      const n = performance.getEntriesByType("navigation")[0];
      const fcp = performance.getEntriesByName("first-contentful-paint")[0];
      return { ttfb: Math.round(n.responseStart), fcp: Math.round(fcp?.startTime ?? -1), charge: Math.round(n.loadEventEnd) };
    });
    const detail = Object.entries(parHote).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([h, o]) => `${h} ${Math.round(o / 1024)} Ko`).join(", ");
    const p = { ...mesures, avionsMs: avions, ko: Math.round(octets / 1024), requetes, erreurs, detail };
    resultats[`page_${passage}`] = p;
    note(`Page (${passage} passage) : réponse ${p.ttfb} ms, 1er affichage ${p.fcp} ms, avions à ${p.avionsMs} ms, ${p.ko} Ko en ${p.requetes} requêtes (${p.detail})${erreurs.length ? ", erreurs : " + erreurs.join(" / ") : ""}`);
    await page.close();
  }
  delete resultats._contexte;
  await navigateur.close();
}

publier("Page");
console.log(JSON.stringify(resultats, null, 1));
