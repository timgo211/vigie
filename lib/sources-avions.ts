// Côté serveur : d'où viennent les avions.
//
// Deux services gratuits, au même format (ADSBexchange v2) :
//   1. adsb.fi  (usage personnel non commercial, 1 demande par seconde)
//   2. adsb.lol (500 demandes par jour sans clé : vite épuisé)
// On essaie adsb.fi d'abord, puis adsb.lol si besoin. Quand un service
// répond « trop de demandes » (429), on le laisse tranquille le temps qu'il
// indique (Retry-After) avant de le réessayer.
import type { AvionBrut } from "./avions.ts";

type Reponse = { ac?: AvionBrut[] };

type Source = {
  nom: string;
  base: string;
  autour: (lat: string, lon: string, dist: number) => string;
  indicatif: (indicatif: string) => string;
  hex: (hex: string) => string;
};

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
];

/** Les services acceptent au maximum 250 milles nautiques autour d'un point. */
export const DIST_MAX_NM = 250;
const DELAI_MAX_MS = 8_000;
/** Une réponse sert 8 secondes (la carte se rafraîchit toutes les 5 s, la veille en profite). */
const DUREE_CACHE_MS = 8_000;
/** adsb.fi : au plus une demande par seconde. */
const ECART_MIN_MS = 1_100;

const cache = new Map<string, { date: number; donnees: Reponse }>();
/** Service en pause (429) jusqu'à cette date. */
const enPause = new Map<string, number>();
const dernierAppel = new Map<string, number>();

/** Une erreur qui dit quand réessayer (pour un message clair à l'utilisateur). */
export class TropDeDemandes extends Error {
  constructor(public reessayerDans: number) {
    super("Trop de demandes aux services d'avions.");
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
    const attente = (dernierAppel.get(source.nom) ?? 0) + ECART_MIN_MS - Date.now();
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
  if (reponse.status === 429) {
    const secondes = Number(reponse.headers.get("retry-after"));
    const pause = Number.isFinite(secondes) && secondes > 0 ? Math.min(secondes, 24 * 3600) * 1000 : 60_000;
    enPause.set(source.nom, Date.now() + pause);
    throw new TropDeDemandes(pause);
  }
  if (!reponse.ok) throw new Error(`${source.nom} a répondu ${reponse.status}`);
  const json = (await reponse.json()) as Reponse & { aircraft?: AvionBrut[] };
  return { ac: json.ac ?? json.aircraft ?? [] };
}

/** Essaie chaque service dans l'ordre ; garde la réponse 5 s en cache. */
async function chercher(cle: string, chemin: (s: Source) => string): Promise<Reponse> {
  const enCache = cache.get(cle);
  if (enCache && Date.now() - enCache.date < DUREE_CACHE_MS) return enCache.donnees;
  let erreur: unknown = null;
  let pauseMin = Infinity;
  for (const source of SOURCES) {
    const finPause = enPause.get(source.nom) ?? 0;
    if (finPause > Date.now()) { pauseMin = Math.min(pauseMin, finPause - Date.now()); continue; }
    try {
      const donnees = await appeler(source, chemin(source));
      cache.set(cle, { date: Date.now(), donnees });
      if (cache.size > 500) cache.clear();
      return donnees;
    } catch (e) {
      console.error(`Avions (${source.nom}) :`, e instanceof Error ? e.message : e);
      if (e instanceof TropDeDemandes) pauseMin = Math.min(pauseMin, e.reessayerDans);
      erreur = e;
    }
  }
  if (pauseMin < Infinity) throw new TropDeDemandes(pauseMin);
  throw erreur ?? new Error("Aucun service d'avions disponible.");
}

/** Les avions autour d'un point (lat et lon déjà arrondis, distance en milles). */
export function avionsAutourDe(lat: number, lon: number, distNm: number): Promise<Reponse> {
  const la = lat.toFixed(1), lo = lon.toFixed(1);
  const dist = Math.min(DIST_MAX_NM, Math.max(1, Math.ceil(distNm / 10) * 10));
  return chercher(`autour/${la}/${lo}/${dist}`, (s) => s.autour(la, lo, dist));
}

/** Un vol par son indicatif (ex. AFR1234). */
export function avionsParIndicatif(indicatif: string): Promise<Reponse> {
  return chercher(`indicatif/${indicatif}`, (s) => s.indicatif(indicatif));
}

/** Un avion par son code hexadécimal OACI (ex. 39856a), où qu'il soit. */
export function avionParHex(hex: string): Promise<Reponse> {
  return chercher(`hex/${hex}`, (s) => s.hex(hex));
}
