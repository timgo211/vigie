// Côté serveur : demander à Transitous les trains qui roulent dans une zone.
// Utilisé par la carte (/api/trains-monde) et par les alertes (veille).
import type { Zone } from "./bateaux.ts";
import { convertirSegments, couperAuCreneau, type SegmentTrain } from "./trains-monde.ts";

const API = process.env.TRANSITOUS_API_URL ?? "https://api.transitous.org";
const DELAI_MAX_MS = 10_000;
/** Les tronçons couvrent les 3 prochaines minutes ; on les garde 1 minute. */
const FENETRE_MS = 3 * 60_000;
const CACHE_MS = 60_000;
/** Transitous demande de se présenter, avec un moyen de contact. */
export const AGENT = "Vigie/1.0 (+https://github.com/timgo211/vigie)";

const cache = new Map<string, { date: number; segments: SegmentTrain[] }>();
/** Demandes en cours : la carte et la veille qui demandent la même zone partagent l'appel. */
const enCours = new Map<string, Promise<SegmentTrain[]>>();

/** Les tronçons parcourus par les trains de la zone dans les minutes qui viennent. */
export async function segmentsDansZone(zone: Zone, zoom: number): Promise<SegmentTrain[]> {
  if (process.env.TRAINS_DEMO === "1") {
    const { segmentsExemple } = await import("./exemple-trains.ts");
    return segmentsExemple();
  }
  // Zone arrondie : deux téléphones qui regardent à peu près la même chose
  // partagent la même réponse (moins d'appels à Transitous).
  // (Le bas arrondi vers le bas, le haut vers le haut : de près, un arrondi simple
  // pouvait réduire la zone à une ligne, donc ne rien renvoyer.)
  const bas = (n: number) => (Math.floor(n * 10) / 10).toFixed(1);
  const haut = (n: number) => (Math.ceil(n * 10) / 10).toFixed(1);
  const cle = `${zoom}/${bas(zone.latMin)},${bas(zone.lonMin)},${haut(zone.latMax)},${haut(zone.lonMax)}`;
  const enCache = cache.get(cle);
  if (enCache && Date.now() - enCache.date < CACHE_MS) return enCache.segments;

  const deja = enCours.get(cle);
  if (deja) return deja;
  const z = { latMin: Number(bas(zone.latMin)), lonMin: Number(bas(zone.lonMin)), latMax: Number(haut(zone.latMax)), lonMax: Number(haut(zone.lonMax)) };
  const demande = demanderDecoupe(z, zoom, 0)
    .then((segments) => {
      if (cache.size > 200) cache.clear();
      cache.set(cle, { date: Date.now(), segments });
      return segments;
    })
    .catch((e) => {
      // Transitous en panne : les tronçons gardés couvrent encore quelques minutes.
      if (enCache && Date.now() - enCache.date < FENETRE_MS) return enCache.segments;
      throw e;
    })
    .finally(() => enCours.delete(cle));
  enCours.set(cle, demande);
  return demande;
}

/** Transitous refuse (422 « too many trips ») une zone trop chargée (Paris au zoom 10). */
export class TropDeTrains extends Error {}

async function demander(zone: Zone, zoom: number, maintenant: number): Promise<SegmentTrain[]> {
  // Précision des tracés conseillée par Transitous selon le zoom.
  const precision = zoom >= 11 ? 5 : zoom >= 8 ? 4 : 3;
  const f = (n: number) => n.toFixed(2);
  const adresse =
    `${API}/api/v6/map/trips?zoom=${zoom}&precision=${precision}` +
    `&min=${f(zone.latMin)},${f(zone.lonMin)}&max=${f(zone.latMax)},${f(zone.lonMax)}` +
    `&startTime=${new Date(maintenant).toISOString()}&endTime=${new Date(maintenant + FENETRE_MS).toISOString()}`;
  const reponse = await fetch(adresse, {
    signal: AbortSignal.timeout(DELAI_MAX_MS),
    cache: "no-store",
    headers: { "User-Agent": AGENT },
  });
  if (reponse.status === 422) throw new TropDeTrains("Transitous : trop de trains dans la zone");
  if (!reponse.ok) throw new Error(`Transitous a répondu ${reponse.status}`);
  // Seulement le bout de tracé utile pendant le créneau demandé (réponse bien plus légère).
  return convertirSegments(await reponse.json(), precision).map((s) => couperAuCreneau(s, maintenant, maintenant + FENETRE_MS));
}

/**
 * Zone trop chargée : on la coupe en 4 et on demande chaque quart (une seule fois).
 * Un quart encore trop chargé est redemandé avec un zoom plus petit : Transitous ne
 * renvoie alors que les trains principaux (mieux que rien).
 */
async function demanderDecoupe(zone: Zone, zoom: number, niveau: number, maintenant = Date.now()): Promise<SegmentTrain[]> {
  try {
    return await demander(zone, zoom, maintenant);
  } catch (e) {
    if (!(e instanceof TropDeTrains)) throw e;
    if (niveau === 0) {
      const latM = (zone.latMin + zone.latMax) / 2, lonM = (zone.lonMin + zone.lonMax) / 2;
      const quarts: Zone[] = [
        { latMin: zone.latMin, latMax: latM, lonMin: zone.lonMin, lonMax: lonM },
        { latMin: zone.latMin, latMax: latM, lonMin: lonM, lonMax: zone.lonMax },
        { latMin: latM, latMax: zone.latMax, lonMin: zone.lonMin, lonMax: lonM },
        { latMin: latM, latMax: zone.latMax, lonMin: lonM, lonMax: zone.lonMax },
      ];
      const parts = await Promise.all(quarts.map((q) => demanderDecoupe(q, zoom, 1, maintenant)));
      // Un train à cheval sur deux quarts revient deux fois : on ne le garde qu'une fois.
      const vus = new Set<string>();
      return parts.flat().filter((s) => { const k = `${s.id}/${s.depart}`; if (vus.has(k)) return false; vus.add(k); return true; });
    }
    if (zoom > 6) return demanderDecoupe(zone, zoom - 3, niveau + 1, maintenant);
    throw e;
  }
}
