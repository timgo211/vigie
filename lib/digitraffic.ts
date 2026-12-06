// Bateaux en mer Baltique (eaux finlandaises) via Digitraffic, le service ouvert
// de l'agence finlandaise des transports (Fintraffic). Gratuit, sans clé,
// licence CC BY 4.0 (citer « Fintraffic / digitraffic.fi »). Il complète Open Waters.
//
// Ce fichier ne contient que la logique (testable sans réseau).
import type { Bateau, Zone } from "./bateaux.ts";
import { capBateau } from "./openwaters.ts";
import { typeDeNavire } from "./bateaux.ts";

/** La zone couverte par les antennes finlandaises (à peu près). */
export const ZONE_DIGITRAFFIC: Zone = { latMin: 58.5, latMax: 66.5, lonMin: 19, lonMax: 31 };

export function toucheDigitraffic(zone: Zone): boolean {
  const z = ZONE_DIGITRAFFIC;
  return z.latMin <= zone.latMax && z.latMax >= zone.latMin && z.lonMin <= zone.lonMax && z.lonMax >= zone.lonMin;
}

/** Centre et rayon (km) d'une zone, pour l'appel « latitude, longitude, radius ». */
export function centreEtRayon(zone: Zone): { latitude: number; longitude: number; rayonKm: number } {
  const latitude = (zone.latMin + zone.latMax) / 2;
  const longitude = (zone.lonMin + zone.lonMax) / 2;
  const dLat = ((zone.latMax - zone.latMin) / 2) * 111.32;
  const dLon = ((zone.lonMax - zone.lonMin) / 2) * 111.32 * Math.cos((latitude * Math.PI) / 180);
  return { latitude, longitude, rayonKm: Math.min(300, Math.max(1, Math.ceil(Math.hypot(dLat, dLon)))) };
}

export type InfosDigitraffic = { name?: string; shipType?: number; destination?: string };

type PointDigitraffic = {
  geometry?: { coordinates?: [number, number] };
  properties?: { mmsi?: number; sog?: number; cog?: number; heading?: number; timestampExternal?: number };
};

/** Positions (GeoJSON) + fiches des navires (nom, type, destination) → bateaux de la zone. */
export function convertirDigitraffic(
  reponse: { features?: PointDigitraffic[] }, infos: Map<number, InfosDigitraffic>, zone: Zone,
): Bateau[] {
  const bateaux: Bateau[] = [];
  for (const f of reponse.features ?? []) {
    const p = f.properties ?? {};
    const c = f.geometry?.coordinates;
    if (typeof p.mmsi !== "number" || !c) continue;
    const [longitude, latitude] = c;
    if (latitude < zone.latMin || latitude > zone.latMax || longitude < zone.lonMin || longitude > zone.lonMax) continue;
    const i = infos.get(p.mmsi);
    bateaux.push({
      mmsi: p.mmsi,
      nom: i?.name?.trim() || null,
      latitude,
      longitude,
      vitesse: typeof p.sog === "number" ? p.sog : null,
      cap: capBateau(p.heading, p.cog, p.sog),
      destination: i?.destination?.trim() || null,
      type: typeDeNavire(i?.shipType),
      vuLe: p.timestampExternal ?? Date.now(),
    });
  }
  return bateaux;
}

/** Fusionne deux listes : un même bateau (MMSI) n'apparaît qu'une fois, la position la plus récente gagne. */
export function fusionnerBateaux(a: Bateau[], b: Bateau[]): Bateau[] {
  const parMmsi = new Map<number, Bateau>();
  for (const x of [...a, ...b]) {
    const deja = parMmsi.get(x.mmsi);
    if (!deja) { parMmsi.set(x.mmsi, x); continue; }
    const recent = x.vuLe >= deja.vuLe ? x : deja;
    const autre = recent === x ? deja : x;
    // On garde la position récente, et on complète ce qui manque avec l'autre.
    parMmsi.set(x.mmsi, { ...recent, nom: recent.nom ?? autre.nom, destination: recent.destination ?? autre.destination, type: recent.type ?? autre.type, cap: recent.cap ?? autre.cap });
  }
  return [...parMmsi.values()];
}
