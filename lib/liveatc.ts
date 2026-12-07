// Radio de la tour de contrôle : Vigie donne seulement un LIEN vers LiveATC.net
// (pas de rediffusion ni de relais du son : ce n'est pas permis par LiveATC).
//
// Vigie n'ouvre le lien que si LiveATC a vraiment un flux pour l'aéroport :
// - en France (et outre-mer), la loi interdit de diffuser publiquement les échanges
//   radio du contrôle aérien : LiveATC n'y a aucun flux, on ne cherche même pas ;
// - ailleurs, le serveur de Vigie regarde un catalogue public des flux LiveATC
//   (route /api/liveatc, catalogue relu une fois par jour) ;
// - sinon, on propose les aéroports couverts les plus proches.
import { distanceKm } from "./distance.ts";

/** La page de recherche officielle de LiveATC pour un aéroport (code OACI, ex. LFPG). */
export function adresseLiveAtc(icao: string): string {
  return `https://www.liveatc.net/search/?icao=${encodeURIComponent(icao.trim().toUpperCase())}`;
}

/** France métropolitaine et outre-mer (codes pays ISO d'OurAirports). */
const PAYS_DIFFUSION_INTERDITE = new Set(["FR", "GP", "MQ", "GF", "RE", "YT", "PM", "BL", "MF", "PF", "NC", "WF"]);

/** Pourquoi l'écoute est impossible par principe dans ce pays (ou null si elle est possible). */
export function raisonInterdiction(pays: string): string | null {
  return PAYS_DIFFUSION_INTERDITE.has(pays.toUpperCase())
    ? "Écoute non disponible : en France, la loi interdit de diffuser publiquement les échanges radio du contrôle aérien. LiveATC n'a donc aucun flux pour les aéroports français."
    : null;
}

/** Un aéroport qui a au moins un flux LiveATC en marche. */
export type StationAtc = { icao: string; nom: string; latitude: number; longitude: number; pays: string | null };

/**
 * Lit le catalogue des flux LiveATC (stations.json, voir la route /api/liveatc) :
 * on garde les aéroports qui ont au moins un flux « up ».
 */
export function lireCatalogue(json: unknown): StationAtc[] {
  const stations = (json as { stations?: unknown })?.stations;
  if (!Array.isArray(stations)) return [];
  const resultat: StationAtc[] = [];
  for (const s of stations as Record<string, unknown>[]) {
    const feeds = Array.isArray(s.feeds) ? (s.feeds as { status?: string }[]) : [];
    if (typeof s.icao !== "string" || typeof s.lat !== "number" || typeof s.lon !== "number") continue;
    if (!feeds.some((f) => f.status === "up")) continue;
    resultat.push({
      icao: s.icao.toUpperCase(), nom: typeof s.name === "string" && s.name ? s.name : s.icao.toUpperCase(),
      latitude: s.lat, longitude: s.lon, pays: typeof s.country === "string" ? s.country : null,
    });
  }
  return resultat;
}

/** Les aéroports couverts les plus proches d'un point (2 000 km au plus), sans celui de départ. */
export function plusProchesCouverts(stations: StationAtc[], centre: { latitude: number; longitude: number }, sauf = "", nombre = 3, rayonKm = 2000): (StationAtc & { distance: number })[] {
  return stations
    .filter((s) => s.icao !== sauf)
    .map((s) => ({ ...s, distance: distanceKm(centre, s) }))
    .filter((s) => s.distance <= rayonKm)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, nombre);
}
