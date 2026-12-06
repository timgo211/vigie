// Météo de l'espace : activité magnétique (indice Kp) et aurores polaires.
// Source : NOAA Space Weather Prediction Center (domaine public, sans clé).
//  - Kp minute par minute : services.swpc.noaa.gov/json/planetary_k_index_1m.json
//  - Kp prévu sur 3 jours : services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json
//  - Ovation (probabilité d'aurore, grille 1°) : services.swpc.noaa.gov/json/ovation_aurora_latest.json
// Ce fichier ne contient que les conversions (testables sans réseau).

export type MeteoEspace = {
  /** Kp actuel (0 à 9) et l'heure de la mesure (ms). */
  kp: number | null;
  kpDate: number | null;
  /** Kp maximum prévu dans les 24 prochaines heures. */
  kpMax24h: number | null;
  /** Aurores : points [longitude, latitude, probabilité %] (seulement ≥ 10 %). */
  aurores: [number, number, number][];
  auroresDate: number | null;
};

/** Heure NOAA « 2026-12-06T07:01:00 » (UTC sans Z) → ms. */
function heureUtc(texte: unknown): number | null {
  if (typeof texte !== "string") return null;
  const t = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(texte) ? texte : `${texte}Z`);
  return Number.isNaN(t) ? null : t;
}

export function kpActuel(brut: unknown): { kp: number | null; date: number | null } {
  if (!Array.isArray(brut) || brut.length === 0) return { kp: null, date: null };
  for (let i = brut.length - 1; i >= 0; i--) {
    const e = brut[i] as { time_tag?: string; estimated_kp?: number; kp_index?: number };
    const kp = typeof e.estimated_kp === "number" ? e.estimated_kp : typeof e.kp_index === "number" ? e.kp_index : null;
    if (kp !== null) return { kp: Math.round(kp * 10) / 10, date: heureUtc(e.time_tag) };
  }
  return { kp: null, date: null };
}

export function kpMaxPrevu(brut: unknown, maintenant: number, heures = 24): number | null {
  if (!Array.isArray(brut)) return null;
  let max: number | null = null;
  for (const e of brut as { time_tag?: string; kp?: number | string }[]) {
    const t = heureUtc(e.time_tag);
    const kp = Number(e.kp);
    if (t === null || !Number.isFinite(kp)) continue;
    if (t + 3 * 3_600_000 >= maintenant && t <= maintenant + heures * 3_600_000) max = Math.max(max ?? 0, kp);
  }
  return max === null ? null : Math.round(max * 10) / 10;
}

export function lireAurores(brut: unknown, seuil = 10): { points: [number, number, number][]; date: number | null } {
  const o = brut as { coordinates?: unknown; "Forecast Time"?: string } | null;
  if (!o || !Array.isArray(o.coordinates)) return { points: [], date: null };
  const points: [number, number, number][] = [];
  for (const c of o.coordinates) {
    if (!Array.isArray(c) || c.length < 3) continue;
    const [lon, lat, p] = c.map(Number);
    if (![lon, lat, p].every(Number.isFinite) || p < seuil) continue;
    points.push([lon > 180 ? lon - 360 : lon, lat, Math.round(p)]);
  }
  return { points, date: heureUtc(o["Forecast Time"]) };
}

/** Probabilité d'aurore au point le plus proche (%). */
export function auroreIci(aurores: [number, number, number][], lat: number, lon: number): number {
  let meilleur = 0;
  for (const [x, y, p] of aurores) {
    const dLon = Math.abs(((x - lon + 540) % 360) - 180);
    if (Math.abs(y - lat) <= 1 && dLon <= 1.5) meilleur = Math.max(meilleur, p);
  }
  return meilleur;
}

/** L'activité en clair, avec l'échelle NOAA des orages géomagnétiques (G1 à G5). */
export function activite(kp: number | null): string {
  if (kp === null) return "inconnue";
  if (kp >= 9) return "orage extrême (G5)";
  if (kp >= 8) return "orage sévère (G4)";
  if (kp >= 7) return "orage fort (G3)";
  if (kp >= 6) return "orage modéré (G2)";
  if (kp >= 5) return "orage faible (G1)";
  if (kp >= 4) return "agitée";
  return "calme";
}

/** À partir de quelle latitude (environ) les aurores peuvent se voir avec ce Kp. */
export function latitudeAurore(kp: number): number {
  return Math.round(66.5 - 2.5 * kp);
}
