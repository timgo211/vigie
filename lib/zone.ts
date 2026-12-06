// Zone d'alerte dessinée sur la carte (un polygone) : au lieu d'un cercle autour
// de moi, on est prévenu de ce qui entre dans cette zone (ex. l'approche d'une
// piste, un bout de côte, une ligne de train).
import { distanceKm } from "./distance.ts";

/** Les coins de la zone, en [longitude, latitude]. */
export type Zone = [number, number][];

export const COINS_MIN = 3;
export const COINS_MAX = 30;
/** Rayon maximum couvert par une zone (km), comme le rayon des alertes. */
const RAYON_ZONE_MAX_KM = 100;

/** Vérifie une zone venue du navigateur (null si absente ou invalide). */
export function lireZone(brut: unknown): Zone | null {
  if (!Array.isArray(brut) || brut.length < COINS_MIN || brut.length > COINS_MAX) return null;
  const zone: Zone = [];
  for (const p of brut) {
    if (!Array.isArray(p) || p.length !== 2) return null;
    const [lon, lat] = p.map(Number);
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    zone.push([Number(lon.toFixed(5)), Number(lat.toFixed(5))]);
  }
  return zone;
}

/** Le point est-il dans la zone ? (méthode du rayon : on compte les bords traversés) */
export function dansZone(latitude: number, longitude: number, zone: Zone): boolean {
  let dedans = false;
  for (let i = 0, j = zone.length - 1; i < zone.length; j = i++) {
    const [xi, yi] = zone[i], [xj, yj] = zone[j];
    if ((yi > latitude) !== (yj > latitude) && longitude < ((xj - xi) * (latitude - yi)) / (yj - yi) + xi) dedans = !dedans;
  }
  return dedans;
}

/** Le cercle qui contient la zone (pour savoir où chercher les avions, bateaux, trains). */
export function cercleDeZone(zone: Zone): { latitude: number; longitude: number; rayonKm: number } {
  const latitude = zone.reduce((s, p) => s + p[1], 0) / zone.length;
  const longitude = zone.reduce((s, p) => s + p[0], 0) / zone.length;
  const centre = { latitude, longitude };
  const loin = Math.max(...zone.map(([lon, lat]) => distanceKm(centre, { latitude: lat, longitude: lon })));
  return { latitude: Number(latitude.toFixed(4)), longitude: Number(longitude.toFixed(4)), rayonKm: Math.min(RAYON_ZONE_MAX_KM, Math.ceil(loin + 1)) };
}
