// Compléments pour la fiche d'un avion :
//  - photo de Planespotters.net (avec le nom du photographe et le lien vers la photo,
//    obligatoires) ;
//  - route (départ, arrivée) de la base d'adsb.lol, quand adsbdb ne la connaît pas.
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
export function convertirRouteset(reponse: unknown): { depart: Aeroport; arrivee: Aeroport } | null {
  const r = (Array.isArray(reponse) ? reponse[0] : null) as { plausible?: boolean | number; _airports?: AeroportAdsbLol[] } | null;
  if (!r || !r.plausible || !Array.isArray(r._airports) || r._airports.length < 2) return null;
  const depart = aeroport(r._airports[0]);
  const arrivee = aeroport(r._airports[r._airports.length - 1]);
  return depart && arrivee ? { depart, arrivee } : null;
}
