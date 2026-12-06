// Petits calculs de géographie pour le mode "autour de moi".

/** Un point sur la Terre. */
export type Point = { latitude: number; longitude: number };

const RAYON_TERRE_KM = 6371;
const enRadians = (degres: number) => (degres * Math.PI) / 180;

/** Distance "à vol d'oiseau" entre deux points, en kilomètres. */
export function distanceKm(a: Point, b: Point): number {
  const dLat = enRadians(b.latitude - a.latitude);
  const dLon = enRadians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(enRadians(a.latitude)) * Math.cos(enRadians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * RAYON_TERRE_KM * Math.asin(Math.sqrt(h));
}

/** Les éléments à moins de `rayonKm` du centre, du plus proche au plus loin. */
export function autourDe<T extends Point>(elements: T[], centre: Point, rayonKm: number): (T & { distance: number })[] {
  return elements
    .map((e) => ({ ...e, distance: distanceKm(centre, e) }))
    .filter((e) => e.distance <= rayonKm)
    .sort((a, b) => a.distance - b.distance);
}

/** Un cercle de `rayonKm` autour du centre, en polygone GeoJSON (pour le dessiner). */
export function cercle(centre: Point, rayonKm: number, cotes = 64): GeoJSON.Feature<GeoJSON.Polygon> {
  const points: [number, number][] = [];
  const dLat = (rayonKm / RAYON_TERRE_KM) * (180 / Math.PI);
  const dLon = dLat / Math.cos(enRadians(centre.latitude));
  for (let i = 0; i <= cotes; i++) {
    const angle = (i / cotes) * 2 * Math.PI;
    points.push([centre.longitude + dLon * Math.cos(angle), centre.latitude + dLat * Math.sin(angle)]);
  }
  return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [points] } };
}

/** Formate une distance pour l'affichage : "800 m" ou "12,4 km". */
export function formaterDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km`;
}
