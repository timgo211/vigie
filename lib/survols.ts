// Survols et bruit près de chez toi : on note les avions qui passent bas et près,
// puis on calcule les heures les plus chargées et un bruit estimé.
// Ce fichier ne contient que la logique (testable sans réseau). Les données restent sur le téléphone.
import type { Avion } from "./avions.ts";
import { distanceKm, type Point } from "./distance.ts";

/** Un survol noté : [heure (ms), hex, altitude en pieds, distance au sol en km, bruit estimé en dB, latitude, longitude]. */
export type Survol = [number, string, number, number, number, number, number];
export type JournalSurvols = Survol[];

/** Rayon pris en compte autour de chez toi, en km. */
export const RAYON_SURVOLS_KM = 10;
/** Au-dessus de cette altitude, l'avion s'entend à peine : on ne le compte pas. */
export const ALTITUDE_MAX_FT = 10_000;
/** On garde 30 jours d'historique et au plus 5 000 survols. */
const DUREE_MS = 30 * 24 * 3_600_000;
const MAX = 5000;
/** Un même avion n'est compté qu'une fois par heure. */
const UNE_HEURE = 3_600_000;

/**
 * Bruit approximatif au sol, en dB(A). Ce n'est PAS une mesure :
 * un avion de ligne fait environ 90 dB à 300 m, et le bruit baisse de 6 dB quand la distance double.
 */
export function bruitEstime(altitudeFt: number, distanceSolKm: number): number {
  const hauteur = Math.max(altitudeFt, 0) * 0.3048;
  const oblique = Math.max(Math.hypot(hauteur, distanceSolKm * 1000), 50);
  const db = 90 - 20 * Math.log10(oblique / 300);
  return Math.round(Math.min(110, Math.max(30, db)));
}

/** Ajoute les avions qui passent bas et près. Renvoie un nouveau journal (ou le même si rien n'a changé). */
export function noterSurvols(journal: JournalSurvols, ici: Point, avions: Avion[], maintenant = Date.now()): JournalSurvols {
  // Dernière fois où chaque avion a été noté (pour ne pas le compter deux fois dans l'heure).
  const derniers = new Map<string, number>();
  for (const s of journal) if (maintenant - s[0] < UNE_HEURE) derniers.set(s[1], s[0]);
  const ajouts: Survol[] = [];
  for (const a of avions) {
    if (typeof a.altitude !== "number" || a.altitude > ALTITUDE_MAX_FT) continue;
    const d = distanceKm(ici, a);
    if (d > RAYON_SURVOLS_KM || derniers.has(a.hex)) continue;
    derniers.set(a.hex, maintenant);
    ajouts.push([maintenant, a.hex, a.altitude, Math.round(d * 10) / 10, bruitEstime(a.altitude, d), a.latitude, a.longitude]);
  }
  const ancien = journal.length > 0 && maintenant - journal[0][0] > DUREE_MS;
  if (ajouts.length === 0 && !ancien) return journal;
  const suivant = [...journal.filter((s) => maintenant - s[0] <= DUREE_MS), ...ajouts];
  return suivant.length > MAX ? suivant.slice(suivant.length - MAX) : suivant;
}

/** Lit un journal enregistré, en jetant ce qui est abîmé. */
export function lireJournal(brut: unknown): JournalSurvols {
  if (!Array.isArray(brut)) return [];
  return brut.filter((s): s is Survol => Array.isArray(s) && s.length === 7 && typeof s[0] === "number" && typeof s[1] === "string" && s.slice(2).every((n) => typeof n === "number"));
}

export type BilanSurvols = {
  total: number;
  /** Nombre de survols pour chaque heure de la journée (0 à 23, heure locale). */
  parHeure: number[];
  /** Les 3 heures les plus chargées, de la plus chargée à la moins chargée. */
  heuresChargees: number[];
  /** Bruit moyen estimé (dB) et part des survols au-dessus de 65 dB. */
  bruitMoyen: number | null;
  partBruyants: number;
  /** Nombre de survols la nuit (22 h - 6 h). */
  nuit: number;
  /** Nombre de jours couverts par le journal. */
  jours: number;
  /** Les survols les plus bruyants. */
  plusBruyants: Survol[];
};

export function bilanSurvols(journal: JournalSurvols, heureLocale: (ms: number) => number = (ms) => new Date(ms).getHours()): BilanSurvols {
  const parHeure = new Array(24).fill(0) as number[];
  let somme = 0;
  let bruyants = 0;
  let nuit = 0;
  for (const s of journal) {
    const h = heureLocale(s[0]);
    parHeure[h]++;
    somme += s[4];
    if (s[4] >= 65) bruyants++;
    if (h >= 22 || h < 6) nuit++;
  }
  const heuresChargees = parHeure.map((n, h) => [n, h]).filter(([n]) => n > 0).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, 3).map(([, h]) => h);
  const jours = journal.length ? Math.max(1, Math.ceil((journal[journal.length - 1][0] - journal[0][0]) / 86_400_000)) : 0;
  return {
    total: journal.length,
    parHeure,
    heuresChargees,
    bruitMoyen: journal.length ? Math.round(somme / journal.length) : null,
    partBruyants: journal.length ? Math.round((bruyants / journal.length) * 100) : 0,
    nuit,
    jours,
    plusBruyants: [...journal].sort((a, b) => b[4] - a[4]).slice(0, 5),
  };
}

/** Couleur d'un point de survol selon le bruit (vert calme → rouge fort). */
export function couleurBruit(db: number): string {
  if (db >= 75) return "#d7263d";
  if (db >= 65) return "#f46036";
  if (db >= 55) return "#f6ae2d";
  return "#2e9e5b";
}
