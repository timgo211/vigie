// Statistiques perso : ce qui est passé près de toi (gardé sur le téléphone).
// Ce fichier ne contient que la logique (testable sans réseau).
import type { Avion } from "./avions.ts";
import type { Bateau } from "./bateaux.ts";
import type { Train } from "./trains-monde.ts";
import { distanceKm, type Point } from "./distance.ts";

/** Un record : la valeur, ce qui l'a fait et quand. */
export type Record_ = { valeur: number; nom: string; date: number };

export type Stats = {
  depuis: number;
  /** Identifiants déjà comptés ("a-<hex>", "b-<mmsi>", "t-<id>") → dernière fois vus. */
  vus: Record<string, number>;
  avions: number;
  bateaux: number;
  trains: number;
  /** Nombre d'avions par code de compagnie (3 lettres de l'indicatif). */
  compagnies: Record<string, number>;
  /** Nombre d'avions par type d'appareil. */
  types: Record<string, number>;
  records: { plusHaut?: Record_; plusRapide?: Record_; plusProche?: Record_; plusLent?: Record_ };
};

/** Rayon compté comme "près de chez toi", en km. */
export const RAYON_STATS_KM = 25;
/** Un même avion revu après ce délai compte comme un nouveau passage. */
const NOUVEAU_PASSAGE_MS = 6 * 3_600_000;
/** On ne garde pas plus d'identifiants que ça (le plus ancien part). */
const VUS_MAX = 3000;

export function statsVides(maintenant = Date.now()): Stats {
  return { depuis: maintenant, vus: {}, avions: 0, bateaux: 0, trains: 0, compagnies: {}, types: {}, records: {} };
}

function battre(actuel: Record_ | undefined, valeur: number, nom: string, date: number, plusGrand: boolean): Record_ | undefined {
  if (!actuel || (plusGrand ? valeur > actuel.valeur : valeur < actuel.valeur)) return { valeur, nom, date };
  return actuel;
}

/** Ajoute ce qui est dans le rayon autour de `ici`. Renvoie de nouvelles stats (ou les mêmes si rien n'a changé). */
export function noterPassages(stats: Stats, ici: Point, avions: Avion[], bateaux: Bateau[], trains: Train[], maintenant = Date.now()): Stats {
  const s: Stats = { ...stats, vus: { ...stats.vus }, compagnies: { ...stats.compagnies }, types: { ...stats.types }, records: { ...stats.records } };
  let change = false;
  const nouveau = (id: string) => {
    const avant = s.vus[id];
    s.vus[id] = maintenant;
    return avant === undefined || maintenant - avant > NOUVEAU_PASSAGE_MS;
  };

  for (const a of avions) {
    const d = distanceKm(ici, a);
    if (d > RAYON_STATS_KM) continue;
    change = true;
    const nom = a.indicatif || a.immatriculation || a.hex;
    if (nouveau(`a-${a.hex}`)) {
      s.avions++;
      const compagnie = /^[A-Z]{3}\d/.test(a.indicatif) ? a.indicatif.slice(0, 3) : null;
      if (compagnie) s.compagnies[compagnie] = (s.compagnies[compagnie] ?? 0) + 1;
      if (a.type) s.types[a.type] = (s.types[a.type] ?? 0) + 1;
    }
    if (typeof a.altitude === "number") s.records.plusHaut = battre(s.records.plusHaut, a.altitude, nom, maintenant, true);
    if (typeof a.vitesse === "number" && a.altitude !== "sol") s.records.plusRapide = battre(s.records.plusRapide, a.vitesse, nom, maintenant, true);
    if (a.altitude !== "sol") s.records.plusProche = battre(s.records.plusProche, Math.round(d * 10) / 10, nom, maintenant, false);
  }
  for (const b of bateaux) {
    if (distanceKm(ici, b) > RAYON_STATS_KM) continue;
    change = true;
    if (nouveau(`b-${b.mmsi}`)) s.bateaux++;
  }
  for (const t of trains) {
    if (distanceKm(ici, t) > RAYON_STATS_KM) continue;
    change = true;
    if (nouveau(`t-${t.id}`)) s.trains++;
  }
  if (!change) return stats;

  // Garder la liste des identifiants raisonnable.
  const ids = Object.keys(s.vus);
  if (ids.length > VUS_MAX) {
    for (const [id] of Object.entries(s.vus).sort((x, y) => x[1] - y[1]).slice(0, ids.length - VUS_MAX)) delete s.vus[id];
  }
  return s;
}

/** Les `n` plus fréquents d'un tableau de comptes, du plus grand au plus petit. */
export function lesPlusFrequents(comptes: Record<string, number>, n = 5): [string, number][] {
  return Object.entries(comptes).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);
}
