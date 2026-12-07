// Lecture des bateaux depuis Open Waters, sans jeton.
//
// Open Waters permet de lire les positions sans compte, par une simple adresse
// web : https://ais.openwaters.io/v1/vessels?bbox=latMin,lonMin,latMax,lonMax
// Limite sans jeton : une zone de 100 degrés carrés au maximum par demande,
// et 120 demandes par minute.

import { typeDeNavire, type Bateau, type Zone } from "./bateaux.ts";

/** Surface maximale d'une demande sans jeton, en degrés carrés. */
export const SURFACE_MAX = 100;

/** Un bateau tel qu'Open Waters le renvoie (point GeoJSON). */
type PointOpenWaters = {
  geometry?: { type?: string; coordinates?: [number, number] };
  properties?: {
    mmsi?: number;
    kind?: string;
    name?: string;
    type?: number;
    cog?: number;
    sog?: number;
    heading?: number;
    destination?: string;
    seen?: string | number;
  };
};

/** Lit une date "vu le" : texte ISO, ou nombre de secondes / millisecondes. */
function lireDate(valeur: string | number | undefined, maintenant: number): number {
  if (typeof valeur === "number") return valeur < 1e12 ? valeur * 1000 : valeur;
  if (typeof valeur === "string") {
    const date = Date.parse(valeur);
    if (!Number.isNaN(date)) return date;
  }
  return maintenant;
}

/**
 * Le cap d'un bateau : le cap vrai (heading), sinon la route sur le fond (cog).
 * Valeurs « inconnues » de l'AIS : heading 511, cog 360. Beaucoup d'émetteurs
 * envoient aussi 0 quand ils ne savent pas : un 0 sur un bateau arrêté sans
 * autre cap est donc traité comme inconnu (sinon tout s'affiche « CAP 000° »).
 * La route sur le fond d'un bateau arrêté ne veut rien dire : on l'ignore.
 */
export function capBateau(heading?: number, cog?: number, sog?: number): number | null {
  const arrete = (sog ?? 0) < 0.5;
  const capVrai = typeof heading === "number" && heading >= 0 && heading < 360 ? heading : null;
  const route = typeof cog === "number" && cog >= 0 && cog < 360 && !arrete ? cog : null;
  if (capVrai !== null && !(capVrai === 0 && arrete && !cog)) return capVrai;
  return route;
}

/** Convertit la réponse GeoJSON d'Open Waters en liste de bateaux. */
export function convertirOpenWaters(
  reponse: { features?: PointOpenWaters[] },
  maintenant = Date.now(),
): Bateau[] {
  const bateaux: Bateau[] = [];
  for (const f of reponse.features ?? []) {
    const p = f.properties ?? {};
    const coord = f.geometry?.coordinates;
    if (typeof p.mmsi !== "number" || !coord) continue;
    // On ne garde que les navires (pas les balises ni les stations à terre).
    if (p.kind && p.kind !== "vessel") continue;
    const [longitude, latitude] = coord;
    if (typeof latitude !== "number" || typeof longitude !== "number") continue;
    bateaux.push({
      mmsi: p.mmsi,
      nom: p.name?.trim() || null,
      // Arrondi au mètre (5 décimales) : la réponse est plus légère, la carte identique.
      latitude: Math.round(latitude * 1e5) / 1e5,
      longitude: Math.round(longitude * 1e5) / 1e5,
      vitesse: typeof p.sog === "number" ? Math.round(p.sog * 10) / 10 : null,
      cap: capBateau(p.heading, p.cog, p.sog),
      destination: p.destination?.trim() || null,
      type: typeDeNavire(p.type),
      vuLe: lireDate(p.seen, maintenant),
    });
  }
  return bateaux;
}

/** Surface d'une zone en degrés carrés. */
export function surface(zone: Zone): number {
  return (zone.latMax - zone.latMin) * (zone.lonMax - zone.lonMin);
}

/**
 * Réduit une zone trop grande autour de son centre, pour respecter la limite
 * sans jeton. Une zone assez petite est renvoyée telle quelle.
 */
export function limiterZone(zone: Zone, max = SURFACE_MAX): Zone {
  const s = surface(zone);
  if (s <= max) return zone;
  const facteur = Math.sqrt(max / s) * 0.999; // un peu de marge pour les arrondis
  const latCentre = (zone.latMin + zone.latMax) / 2;
  const lonCentre = (zone.lonMin + zone.lonMax) / 2;
  const demiLat = ((zone.latMax - zone.latMin) / 2) * facteur;
  const demiLon = ((zone.lonMax - zone.lonMin) / 2) * facteur;
  return {
    latMin: latCentre - demiLat,
    latMax: latCentre + demiLat,
    lonMin: lonCentre - demiLon,
    lonMax: lonCentre + demiLon,
  };
}
