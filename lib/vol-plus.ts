// Compléments pour la fiche d'un avion :
//  - photo de Planespotters.net (avec le nom du photographe et le lien vers la photo,
//    obligatoires) ;
//  - route (départ, arrivée) de la base d'adsb.lol, quand adsbdb ne la connaît pas ;
//  - route de hexdb.io en dernier secours (codes OACI des aéroports, puis détails).
import type { Aeroport } from "./vol.ts";

export type PhotoAvion = { miniature: string; lien: string; photographe: string | null };

/** Lit la réponse de api.planespotters.net/pub/photos/hex/<hex> (première photo). */
export function convertirPlanespotters(reponse: unknown): PhotoAvion | null {
  const p = (reponse as { photos?: Record<string, unknown>[] } | null)?.photos?.[0];
  const src = (p?.thumbnail_large as { src?: string } | undefined)?.src ?? (p?.thumbnail as { src?: string } | undefined)?.src;
  if (!p || typeof src !== "string" || typeof p.link !== "string") return null;
  return { miniature: src, lien: p.link, photographe: typeof p.photographer === "string" ? p.photographer : null };
}

type AeroportAdsbLol = { name?: string; icao?: string; iata?: string; location?: string; countryiso2?: string; lat?: number; lon?: number };

function aeroport(a: AeroportAdsbLol | undefined): Aeroport | null {
  if (!a?.name || typeof a.lat !== "number" || typeof a.lon !== "number") return null;
  return { iata: a.iata || null, icao: a.icao || null, nom: a.name, ville: a.location || null, pays: a.countryiso2 || null, latitude: a.lat, longitude: a.lon };
}

/**
 * Lit la réponse de api.adsb.lol/api/0/routeset (une liste, un élément par avion).
 * On ne garde la route que si adsb.lol la juge « plausible » (cohérente avec la
 * position de l'avion). Vol à escales : premier et dernier aéroport.
 */
export function convertirRouteset(
  reponse: unknown,
  /** true : garder aussi une route jugée peu plausible (dernier recours, vérifiée ensuite dans l'appli). */
  memeDouteuse = false,
): { depart: Aeroport; arrivee: Aeroport } | null {
  const r = (Array.isArray(reponse) ? reponse[0] : null) as { plausible?: boolean | number; _airports?: AeroportAdsbLol[] } | null;
  if (!r || (!r.plausible && !memeDouteuse) || !Array.isArray(r._airports) || r._airports.length < 2) return null;
  const depart = aeroport(r._airports[0]);
  const arrivee = aeroport(r._airports[r._airports.length - 1]);
  return depart && arrivee ? { depart, arrivee } : null;
}

/**
 * Lit la réponse de hexdb.io/api/v1/route/icao/<indicatif> : { route: "CYUL-LSGG" }.
 * Vol à escales ("A-B-C") : premier et dernier aéroport. null si inconnue.
 */
export function convertirRouteHexdb(reponse: unknown): { depart: string; arrivee: string } | null {
  const route = (reponse as { route?: unknown } | null)?.route;
  if (typeof route !== "string") return null;
  const codes = route.split("-").map((c) => c.trim().toUpperCase()).filter((c) => /^[A-Z0-9]{3,4}$/.test(c));
  if (codes.length < 2 || codes[0] === codes[codes.length - 1]) return null;
  return { depart: codes[0], arrivee: codes[codes.length - 1] };
}

/** Lit la réponse de hexdb.io/api/v1/airport/icao/<code> (nom, IATA, position). */
export function convertirAeroportHexdb(reponse: unknown): Aeroport | null {
  const a = reponse as { airport?: string; icao?: string; iata?: string; region_name?: string; country_code?: string; latitude?: number | string; longitude?: number | string } | null;
  const lat = Number(a?.latitude), lon = Number(a?.longitude);
  if (!a?.airport || a.latitude === undefined || a.longitude === undefined || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { iata: a.iata || null, icao: a.icao || null, nom: a.airport, ville: a.region_name || null, pays: a.country_code || null, latitude: lat, longitude: lon };
}
