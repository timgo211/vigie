// Météo sur la carte (gratuit, usage personnel) :
// - radar de pluie : RainViewer (https://www.rainviewer.com/api.html), lien obligatoire ;
// - vent au sol : Open-Meteo (https://open-meteo.com), licence CC BY 4.0.
// Les deux sont appelés directement par le téléphone (pas par notre serveur).
// Ce fichier ne contient que la logique (testable sans réseau).
import type { Zone } from "./bateaux.ts";

export const RAINVIEWER_INDEX = "https://api.rainviewer.com/public/weather-maps.json";
/** Le radar n'existe pas en tuiles au-delà du zoom 7 : la carte agrandit les tuiles du zoom 7. */
export const RADAR_ZOOM_MAX = 7;

/** L'adresse des tuiles de la dernière image radar, ou null si la réponse est illisible. */
export function tuilesRadar(index: unknown): string | null {
  const r = index as { host?: string; radar?: { past?: { path?: string }[]; nowcast?: { path?: string }[] } } | null;
  const derniere = r?.radar?.past?.at(-1)?.path;
  if (!r?.host || !derniere) return null;
  // Couleurs "2" (bleu universel), lissage et neige activés.
  return `${r.host}${derniere}/256/{z}/{x}/{y}/2/1_1.png`;
}

/** Une grille de points régulière sur la zone visible (cote × cote points). */
export function grille(zone: Zone, cote = 5): { latitude: number; longitude: number }[] {
  const points: { latitude: number; longitude: number }[] = [];
  for (let i = 0; i < cote; i++) {
    for (let j = 0; j < cote; j++) {
      points.push({
        latitude: Number((zone.latMin + ((i + 0.5) * (zone.latMax - zone.latMin)) / cote).toFixed(2)),
        longitude: Number((zone.lonMin + ((j + 0.5) * (zone.lonMax - zone.lonMin)) / cote).toFixed(2)),
      });
    }
  }
  return points;
}

/** L'adresse Open-Meteo pour le vent actuel en plusieurs points d'un coup. */
export function adresseVent(points: { latitude: number; longitude: number }[]): string {
  const lat = points.map((p) => p.latitude).join(",");
  const lon = points.map((p) => p.longitude).join(",");
  return `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=kmh`;
}

/** Le vent en un point : vitesse et rafales en km/h, direction d'où il vient (°). */
export type Vent = { latitude: number; longitude: number; vitesse: number; rafales: number | null; direction: number };

/** Lit la réponse d'Open-Meteo (un objet pour un point, une liste pour plusieurs). */
export function convertirVent(reponse: unknown): Vent[] {
  const liste = Array.isArray(reponse) ? reponse : [reponse];
  const vents: Vent[] = [];
  for (const r of liste as { latitude?: number; longitude?: number; current?: { wind_speed_10m?: number; wind_direction_10m?: number; wind_gusts_10m?: number } }[]) {
    const c = r?.current;
    if (typeof r?.latitude !== "number" || typeof r.longitude !== "number" || typeof c?.wind_speed_10m !== "number" || typeof c.wind_direction_10m !== "number") continue;
    vents.push({
      latitude: r.latitude, longitude: r.longitude,
      vitesse: Math.round(c.wind_speed_10m),
      rafales: typeof c.wind_gusts_10m === "number" ? Math.round(c.wind_gusts_10m) : null,
      direction: c.wind_direction_10m,
    });
  }
  return vents;
}
