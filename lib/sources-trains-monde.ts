// Côté serveur : demander à Transitous les trains qui roulent dans une zone.
// Utilisé par la carte (/api/trains-monde) et par les alertes (veille).
import type { Zone } from "./bateaux.ts";
import { convertirSegments, couperAuCreneau, type SegmentTrain } from "./trains-monde.ts";

const API = process.env.TRANSITOUS_API_URL ?? "https://api.transitous.org";
/** Paris au zoom 10 : jusqu'à 14 Mo de réponse, il faut laisser le temps. */
const DELAI_MAX_MS = 15_000;
/** Les tronçons couvrent les 3 prochaines minutes ; on les garde 1 minute. */
const FENETRE_MS = 3 * 60_000;
const CACHE_MS = 60_000;
/** Zoom de la carte à partir duquel bus, trams et métros sont affichés (comme dans Carte.tsx). */
const ZOOM_URBAINS = 11;
/** Zoom Transitous qui renvoie tous les trains mais pas les bus. */
const ZOOM_TRAINS_SEULS = 8;
/** Transitous demande de se présenter, avec un moyen de contact. */
export const AGENT = "Vigie/1.0 (+https://github.com/timgo211/vigie)";

const cache = new Map<string, { date: number; segments: SegmentTrain[]; dureeMs: number }>();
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
  // Les bus, trams et métros ne sont affichés qu'à partir du zoom 11. En dessous, on demande
  // Transitous au zoom 8 : il renvoie alors tous les trains (TGV, TER, RER, Transilien) mais
  // pas les bus. Mesuré le 07/12 autour de Paris : 658 tronçons (3,6 Mo) au lieu de 10 800
  // (15 Mo, dont 95 % de bus et métros), et plus de refus « too many trips ».
  const zoomSource = zoom >= ZOOM_URBAINS ? zoom : Math.min(zoom, ZOOM_TRAINS_SEULS);
  const precision = zoom >= 11 ? 5 : zoom >= 8 ? 4 : 3;
  const cle = `${zoomSource}/${precision}/${bas(zone.latMin)},${bas(zone.lonMin)},${haut(zone.latMax)},${haut(zone.lonMax)}`;
  const enCache = cache.get(cle);
  if (enCache && Date.now() - enCache.date < enCache.dureeMs) return enCache.segments;

  const deja = enCours.get(cle);
  if (deja) return deja;
  const z = { latMin: Number(bas(zone.latMin)), lonMin: Number(bas(zone.lonMin)), latMax: Number(haut(zone.latMax)), lonMax: Number(haut(zone.lonMax)) };
  const infos = { court: false };
  const demande = demanderDecoupe(z, { zoom: zoomSource, precision }, 0, Date.now(), infos)
    .then((segments) => {
      if (cache.size > 200) cache.clear();
      cache.set(cle, { date: Date.now(), segments, dureeMs: infos.court ? CACHE_COURT_MS : CACHE_MS });
      return segments;
    })
    .catch((e) => {
      // Transitous en panne : les tronçons gardés couvrent encore quelques minutes.
      if (enCache && Date.now() - enCache.date < FENETRE_COURTE_MS) return enCache.segments;
      throw e;
    })
    .finally(() => enCours.delete(cle));
  enCours.set(cle, demande);
  return demande;
}

/** Transitous refuse (422 « too many trips ») une zone trop chargée (Paris au zoom 10). */
export class TropDeTrains extends Error {}

/** Zoom demandé à Transitous et précision des tracés (conseillée selon le zoom de la carte). */
type Niveau = { zoom: number; precision: number };

async function demander(zone: Zone, { zoom, precision }: Niveau, maintenant: number, fenetreMs: number): Promise<SegmentTrain[]> {
  const f = (n: number) => n.toFixed(2);
  const adresse =
    `${API}/api/v6/map/trips?zoom=${zoom}&precision=${precision}` +
    `&min=${f(zone.latMin)},${f(zone.lonMin)}&max=${f(zone.latMax)},${f(zone.lonMax)}` +
    `&startTime=${new Date(maintenant).toISOString()}&endTime=${new Date(maintenant + fenetreMs).toISOString()}`;
  const reponse = await fetch(adresse, {
    signal: AbortSignal.timeout(DELAI_MAX_MS),
    cache: "no-store",
    headers: { "User-Agent": AGENT },
  });
  if (reponse.status === 422) throw new TropDeTrains("Transitous : trop de trains dans la zone");
  if (!reponse.ok) throw new Error(`Transitous a répondu ${reponse.status}`);
  // Seulement le bout de tracé utile pendant le créneau demandé (réponse bien plus légère).
  return convertirSegments(await reponse.json(), precision).map((s) => couperAuCreneau(s, maintenant, maintenant + fenetreMs));
}

/** Créneau raccourci pour une zone très chargée (Paris) : moins de tronçons par réponse. */
const FENETRE_COURTE_MS = 90_000;
/** Une réponse au créneau raccourci ne sert que 30 s (la carte la garde ensuite 55 s : 85 s < 90 s). */
const CACHE_COURT_MS = 30_000;

/**
 * Zone trop chargée (422) : on la coupe en 4 et on demande chaque quart. Un quart encore
 * trop chargé est redemandé sur un créneau d'1 min 30 au lieu de 3 min (mesuré le 07/12 :
 * Paris au zoom 10 avec les bus passe sur 2 min, pas sur 3). `infos.court` dit si un
 * créneau raccourci a servi.
 */
async function demanderDecoupe(zone: Zone, zoom: Niveau, niveau: number, maintenant: number, infos: { court: boolean }, fenetreMs = FENETRE_MS): Promise<SegmentTrain[]> {
  try {
    return await demander(zone, zoom, maintenant, fenetreMs);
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
      const parts = await Promise.all(quarts.map((q) => demanderDecoupe(q, zoom, 1, maintenant, infos)));
      // Un train à cheval sur deux quarts revient deux fois : on ne le garde qu'une fois.
      const vus = new Set<string>();
      return parts.flat().filter((s) => { const k = `${s.id}/${s.depart}`; if (vus.has(k)) return false; vus.add(k); return true; });
    }
    if (fenetreMs > FENETRE_COURTE_MS) {
      infos.court = true;
      return demanderDecoupe(zone, zoom, niveau + 1, maintenant, infos, FENETRE_COURTE_MS);
    }
    throw e;
  }
}
