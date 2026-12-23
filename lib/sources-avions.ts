// Côté serveur : d'où viennent les avions.
//
// Quatre services gratuits :
//   1. adsb.fi  (usage personnel non commercial, 1 demande par seconde)
//   2. adsb.lol (500 demandes par jour sans clé : vite épuisé)
//   3. airplanes.live (usage non commercial, 1 demande par seconde)
//   4. OpenSky Network, en dernier secours (sans compte : 400 « crédits » par
//      jour, positions toutes les 10 s, usage non commercial). On suit le quota
//      restant qu'il annonce et on s'arrête avant de l'épuiser.
// On essaie dans cet ordre. Quand un service
// répond « trop de demandes » (429), on le laisse tranquille le temps qu'il
// indique (Retry-After) avant de le réessayer.
import type { AvionBrut } from "./avions.ts";

/** `vieille` : réponse resservie pendant une panne (tous les services ont échoué). */
type Reponse = { ac?: AvionBrut[]; vieille?: boolean };

type Source = {
  nom: string;
  base: string;
  autour: (lat: string, lon: string, dist: number) => string;
  /** null = ce service ne sait pas chercher comme ça (on passe au suivant). */
  indicatif: (indicatif: string) => string | null;
  hex: (hex: string) => string;
  /** Écart minimum entre deux appels (ms). */
  ecartMs?: number;
  /** Durée de vie d'une réponse en cache (ms), si différente. */
  cacheMs?: number;
  /** Lecture de la réponse si elle n'est pas au format ADSBexchange. */
  lire?: (json: unknown) => Reponse;
};

/** Une zone carrée autour d'un point, pour OpenSky (qui demande une boîte lat/lon). */
export function boiteAutour(lat: number, lon: number, distNm: number) {
  const dLat = distNm / 60;
  const dLon = distNm / (60 * Math.max(0.1, Math.cos((lat * Math.PI) / 180)));
  const f = (x: number) => x.toFixed(2);
  return { lamin: f(Math.max(-90, lat - dLat)), lamax: f(Math.min(90, lat + dLat)), lomin: f(Math.max(-180, lon - dLon)), lomax: f(Math.min(180, lon + dLon)) };
}

/**
 * Réponse OpenSky (/states/all) → format ADSBexchange. Une ligne = [icao24, indicatif,
 * pays, t_pos, t_contact, lon, lat, alt_baro (m), au_sol, vitesse (m/s), route,
 * vitesse verticale (m/s), capteurs, alt_geo, squawk, …].
 */
export function lireOpenSky(json: unknown): Reponse {
  const etats = (json as { states?: unknown[][] | null } | null)?.states ?? [];
  const ac: AvionBrut[] = [];
  for (const e of etats) {
    if (!Array.isArray(e) || typeof e[0] !== "string" || typeof e[5] !== "number" || typeof e[6] !== "number") continue;
    const num = (x: unknown) => (typeof x === "number" ? x : undefined);
    const altM = num(e[7]), vitesse = num(e[9]), vv = num(e[11]);
    ac.push({
      hex: e[0],
      flight: typeof e[1] === "string" ? e[1] : undefined,
      lat: e[6],
      lon: e[5],
      alt_baro: e[8] === true ? "ground" : altM !== undefined ? Math.round(altM * 3.28084) : undefined,
      gs: vitesse !== undefined ? Math.round(vitesse * 1.94384) : undefined,
      track: num(e[10]),
      baro_rate: vv !== undefined ? Math.round(vv * 196.85) : undefined,
      squawk: typeof e[14] === "string" ? e[14] : undefined,
    } as AvionBrut);
  }
  return { ac };
}

const SOURCES: Source[] = [
  {
    nom: "adsb.fi",
    base: process.env.ADSBFI_API_URL ?? "https://opendata.adsb.fi/api",
    autour: (lat, lon, dist) => `/v3/lat/${lat}/lon/${lon}/dist/${dist}`,
    indicatif: (i) => `/v2/callsign/${i}`,
    hex: (h) => `/v2/hex/${h}`,
  },
  {
    nom: "adsb.lol",
    base: process.env.ADSB_API_URL ?? "https://api.adsb.lol",
    autour: (lat, lon, dist) => `/v2/lat/${lat}/lon/${lon}/dist/${dist}`,
    indicatif: (i) => `/v2/callsign/${i}`,
    hex: (h) => `/v2/hex/${h}`,
  },
  {
    nom: "airplanes.live",
    base: "https://api.airplanes.live",
    autour: (lat, lon, dist) => `/v2/point/${lat}/${lon}/${dist}`,
    indicatif: (i) => `/v2/callsign/${i}`,
    hex: (h) => `/v2/hex/${h}`,
  },
  {
    nom: "OpenSky",
    base: "https://opensky-network.org/api",
    autour: (lat, lon, dist) => {
      // Zone limitée à ~100 milles : au-delà, une demande coûte plus de crédits.
      const b = boiteAutour(Number(lat), Number(lon), Math.min(dist, 100));
      return `/states/all?lamin=${b.lamin}&lomin=${b.lomin}&lamax=${b.lamax}&lomax=${b.lomax}`;
    },
    indicatif: () => null, // OpenSky ne cherche pas par indicatif
    hex: (h) => `/states/all?icao24=${h.toLowerCase()}`,
    ecartMs: 30_000, // au plus 2 demandes par minute : le quota du jour tient plus longtemps
    cacheMs: 30_000,
    lire: lireOpenSky,
  },
];

/** OpenSky : on s'arrête quand il reste moins de crédits que ça pour la journée. */
const RESERVE_OPENSKY = 20;
/** Fin de la journée UTC (remise à zéro des crédits OpenSky). */
const minuitUtc = () => { const d = new Date(); d.setUTCHours(24, 0, 0, 0); return d.getTime(); };

/** Les services acceptent au maximum 250 milles nautiques autour d'un point. */
export const DIST_MAX_NM = 250;
const DELAI_MAX_MS = 8_000;
/** Une réponse sert 8 secondes (la carte se rafraîchit toutes les 5 s, la veille en profite). */
const DUREE_CACHE_MS = 8_000;
/** adsb.fi : au plus une demande par seconde. */
const ECART_MIN_MS = 1_100;

/** Le cercle demandé (degrés et milles nautiques). */
type Zone = { lat: number; lon: number; dist: number };
const cache = new Map<string, { date: number; donnees: Reponse; dureeMs: number; zone?: Zone }>();
/** Service en pause (429) jusqu'à cette date. */
const enPause = new Map<string, number>();
const dernierAppel = new Map<string, number>();

/** Une erreur qui dit quand réessayer (pour un message clair à l'utilisateur). */
export class TropDeDemandes extends Error {
  reessayerDans: number;
  constructor(reessayerDans: number) {
    super("Trop de demandes aux services d'avions.");
    this.reessayerDans = reessayerDans;
  }
}

/**
 * File d'attente par service : les appels partent un par un, espacés d'au moins
 * 1,1 s (la carte, la veille, l'appli Android et les favoris appellent en même temps ;
 * sans file, deux appels simultanés dépassaient la limite et déclenchaient des 429).
 */
const files = new Map<string, Promise<unknown>>();
function chacunSonTour<T>(source: Source, faire: () => Promise<T>): Promise<T> {
  const precedent = files.get(source.nom) ?? Promise.resolve();
  const suivant = precedent.catch(() => {}).then(async () => {
    const attente = (dernierAppel.get(source.nom) ?? 0) + (source.ecartMs ?? ECART_MIN_MS) - Date.now();
    // Service lent à rappeler (OpenSky) : on ne fait pas attendre la carte, on passe.
    if (source.ecartMs && attente > 3_000) throw new TropDeDemandes(attente);
    if (attente > 0) await new Promise((r) => setTimeout(r, attente));
    dernierAppel.set(source.nom, Date.now());
    return faire();
  });
  files.set(source.nom, suivant);
  return suivant;
}

function appeler(source: Source, chemin: string): Promise<Reponse> {
  return chacunSonTour(source, () => appelerMaintenant(source, chemin));
}

async function appelerMaintenant(source: Source, chemin: string): Promise<Reponse> {
  // En pause depuis la mise en file : inutile d'appeler (un 429 compte aussi dans la limite).
  if ((enPause.get(source.nom) ?? 0) > Date.now()) throw new TropDeDemandes((enPause.get(source.nom) ?? 0) - Date.now());
  const reponse = await fetch(`${source.base}${chemin}`, {
    signal: AbortSignal.timeout(DELAI_MAX_MS),
    cache: "no-store",
    headers: { "User-Agent": "Vigie/1.0 (+https://github.com/timgo211/vigie)" },
  });
  // Quota annoncé (OpenSky) : on garde une réserve, puis pause jusqu'à minuit UTC.
  const restant = Number(reponse.headers.get("x-rate-limit-remaining") ?? NaN);
  if (Number.isFinite(restant) && restant < RESERVE_OPENSKY) enPause.set(source.nom, minuitUtc());
  if (reponse.status === 429) {
    const secondes = Number(reponse.headers.get("retry-after") ?? reponse.headers.get("x-rate-limit-retry-after-seconds"));
    const pause = Number.isFinite(secondes) && secondes > 0 ? Math.min(secondes, 24 * 3600) * 1000 : 60_000;
    enPause.set(source.nom, Date.now() + pause);
    throw new TropDeDemandes(pause);
  }
  if (!reponse.ok) throw new Error(`${source.nom} a répondu ${reponse.status}`);
  const json = (await reponse.json()) as Reponse & { aircraft?: AvionBrut[] };
  if (source.lire) return source.lire(json);
  return { ac: json.ac ?? json.aircraft ?? [] };
}

/** Une réponse plus vieille que ça n'est plus resservie, même en cas de panne. */
const SECOURS_MAX_MS = 90_000;
/** Demandes en cours : deux appels identiques au même moment partagent la même réponse. */
const enCours = new Map<string, Promise<Reponse>>();

/**
 * Essaie chaque service dans l'ordre ; garde la réponse quelques secondes en cache.
 * Si tous les services échouent, on ressert la dernière bonne réponse de moins de
 * 90 s (marquée `vieille`) : mieux vaut des avions vieux de 30 s qu'une carte vide.
 */
function chercher(cle: string, chemin: (s: Source) => string | null, zone?: Zone): Promise<Reponse> {
  const enCache = cache.get(cle);
  if (enCache && Date.now() - enCache.date < enCache.dureeMs) return Promise.resolve(enCache.donnees);
  const deja = enCours.get(cle);
  if (deja) return deja;
  const demande = chercherMaintenant(cle, chemin, zone).finally(() => enCours.delete(cle));
  enCours.set(cle, demande);
  return demande;
}

async function chercherMaintenant(cle: string, chemin: (s: Source) => string | null, zone?: Zone): Promise<Reponse> {
  let erreur: unknown = null;
  let pauseMin = Infinity;
  for (const source of SOURCES) {
    const finPause = enPause.get(source.nom) ?? 0;
    if (finPause > Date.now()) { pauseMin = Math.min(pauseMin, finPause - Date.now()); continue; }
    const c = chemin(source);
    if (c === null) continue;
    try {
      const donnees = await appeler(source, c);
      if (cache.size > 500) cache.clear();
      cache.set(cle, { date: Date.now(), donnees, dureeMs: source.cacheMs ?? DUREE_CACHE_MS,
        // OpenSky ne regarde jamais plus loin que 100 milles.
        zone: zone && source.nom === "OpenSky" ? { ...zone, dist: Math.min(zone.dist, 100) } : zone });
      return donnees;
    } catch (e) {
      console.error(`Avions (${source.nom}) :`, e instanceof Error ? e.message : e);
      if (e instanceof TropDeDemandes) pauseMin = Math.min(pauseMin, e.reessayerDans);
      erreur = e;
    }
  }
  const ancienne = cache.get(cle);
  if (ancienne && Date.now() - ancienne.date < SECOURS_MAX_MS) return { ...ancienne.donnees, vieille: true };
  if (pauseMin < Infinity) throw new TropDeDemandes(pauseMin);
  throw erreur ?? new Error("Aucun service d'avions disponible.");
}

/** Distance entre deux points, en milles nautiques. */
function distanceNm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2
    + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * 3440.065 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** La réponse gardée la plus récente dont le cercle contient toute la zone demandée. */
function reponseCouvrante(z: Zone, ageMax: (dureeMs: number) => number): Reponse | null {
  let meilleure: { date: number; donnees: Reponse } | null = null;
  for (const e of cache.values()) {
    if (!e.zone || Date.now() - e.date >= ageMax(e.dureeMs)) continue;
    if (distanceNm(z.lat, z.lon, e.zone.lat, e.zone.lon) + z.dist > e.zone.dist) continue;
    if (!meilleure || e.date > meilleure.date) meilleure = e;
  }
  return meilleure?.donnees ?? null;
}

/** On demande toujours au moins ce rayon : se déplacer de près ne refait pas d'appel. */
const RAYON_MIN_NM = 60;

/**
 * Les avions autour d'un point (distance en milles). On demande une zone plus large
 * que l'écran : tant que la carte reste dedans, la même réponse sert.
 */
export async function avionsAutourDe(lat: number, lon: number, distNm: number): Promise<Reponse> {
  const voulue: Zone = { lat, lon, dist: Math.min(DIST_MAX_NM, Math.max(1, distNm)) };
  const limiter = (r: Reponse): Reponse => ({
    ...r,
    ac: (r.ac ?? []).filter((a) => typeof a.lat !== "number" || typeof a.lon !== "number"
      || distanceNm(lat, lon, a.lat, a.lon) <= voulue.dist),
  });
  const fraiche = reponseCouvrante(voulue, (duree) => duree);
  if (fraiche) return limiter(fraiche);

  const la = lat.toFixed(1), lo = lon.toFixed(1);
  // + 5 milles : l'arrondi du centre ne doit pas laisser un bord de l'écran sans avions.
  const dist = Math.min(DIST_MAX_NM, Math.max(RAYON_MIN_NM, Math.ceil((voulue.dist + 5) / 10) * 10));
  try {
    return limiter(await chercher(`autour/${la}/${lo}/${dist}`, (s) => s.autour(la, lo, dist), { lat: Number(la), lon: Number(lo), dist }));
  } catch (e) {
    // Plus personne ne répond : une réponse voisine récente vaut mieux qu'une carte vide.
    const ancienne = reponseCouvrante(voulue, () => SECOURS_MAX_MS);
    if (ancienne) return { ...limiter(ancienne), vieille: true };
    throw e;
  }
}

/** Un vol par son indicatif (ex. AFR1234). */
export function avionsParIndicatif(indicatif: string): Promise<Reponse> {
  return chercher(`indicatif/${indicatif}`, (s) => s.indicatif(indicatif));
}

/** Un avion par son code hexadécimal OACI (ex. 39856a), où qu'il soit. */
export function avionParHex(hex: string): Promise<Reponse> {
  return chercher(`hex/${hex}`, (s) => s.hex(hex));
}
