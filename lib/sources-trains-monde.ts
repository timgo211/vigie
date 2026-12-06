// Côté serveur : demander à Transitous les trains qui roulent dans une zone.
// Utilisé par la carte (/api/trains-monde) et par les alertes (veille).
import type { Zone } from "./bateaux.ts";
import { convertirSegments, type SegmentTrain } from "./trains-monde.ts";

const API = process.env.TRANSITOUS_API_URL ?? "https://api.transitous.org";
const DELAI_MAX_MS = 10_000;
/** Les tronçons couvrent les 3 prochaines minutes ; on les garde 1 minute. */
const FENETRE_MS = 3 * 60_000;
const CACHE_MS = 60_000;
/** Transitous demande de se présenter, avec un moyen de contact. */
export const AGENT = "Vigie/1.0 (+https://github.com/timgo211/vigie)";

const cache = new Map<string, { date: number; segments: SegmentTrain[] }>();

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

  // Précision des tracés conseillée par Transitous selon le zoom.
  const precision = zoom >= 11 ? 5 : zoom >= 8 ? 4 : 3;
  const maintenant = Date.now();
  const adresse =
    `${API}/api/v6/map/trips?zoom=${zoom}&precision=${precision}` +
    `&min=${bas(zone.latMin)},${bas(zone.lonMin)}&max=${haut(zone.latMax)},${haut(zone.lonMax)}` +
    `&startTime=${new Date(maintenant).toISOString()}&endTime=${new Date(maintenant + FENETRE_MS).toISOString()}`;
  const reponse = await fetch(adresse, {
    signal: AbortSignal.timeout(DELAI_MAX_MS),
    cache: "no-store",
    headers: { "User-Agent": AGENT },
  });
  if (!reponse.ok) throw new Error(`Transitous a répondu ${reponse.status}`);
  const segments = convertirSegments(await reponse.json(), precision);
  cache.set(cle, { date: Date.now(), segments });
  if (cache.size > 200) cache.clear();
  return segments;
}
