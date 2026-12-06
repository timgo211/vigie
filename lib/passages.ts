// Passages de satellites au-dessus d'un lieu (ISS, station chinoise, Hubble…).
// Un passage est « visible à l'œil nu » quand il fait nuit chez l'observateur
// (Soleil à plus de 6° sous l'horizon) et que le satellite, lui, est encore
// éclairé par le Soleil (hors de l'ombre de la Terre).
// Calcul local (satellite.js + astronomy-engine), rien à télécharger de plus.
import * as Astronomy from "astronomy-engine";
import { ecfToLookAngles, eciToEcf, gstime, propagate } from "satellite.js";
import { RAYON_TERRE_KM, type Satellite } from "./espace.ts";

export type Passage = {
  id: number;
  nom: string;
  /** Début, plus haut point et fin (ms). */
  debut: number;
  heureMax: number;
  fin: number;
  /** Hauteur maximale au-dessus de l'horizon (degrés). */
  hauteurMax: number;
  /** D'où il arrive et où il repart (N, NE, E…). */
  depuis: string;
  vers: string;
  /** Visible à l'œil nu (nuit chez soi, satellite au soleil). */
  visible: boolean;
};

// Les objets suivis et le choix des alertes : dans un petit fichier à part (sans calcul lourd).
export { SATELLITES_PASSAGES, OBJETS_PASSAGES, CHOIX_PASSAGES_VIDE, HAUTEUR_PROCHE, lireChoixPassages, passageAPrevenir, type ChoixPassages } from "./choix-passages.ts";
import { SATELLITES_PASSAGES } from "./choix-passages.ts";

const POINTS = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
export function pointCardinal(azimutDeg: number): string {
  return POINTS[Math.round((((azimutDeg % 360) + 360) % 360) / 45) % 8];
}

/** Direction du Soleil (unitaire, repère équatorial) à cette date. */
function directionSoleil(date: Date): [number, number, number] {
  const v = Astronomy.GeoVector(Astronomy.Body.Sun, date, true);
  const n = Math.hypot(v.x, v.y, v.z);
  return [v.x / n, v.y / n, v.z / n];
}

/** Hauteur du Soleil (degrés) chez l'observateur. */
export function hauteurSoleil(lat: number, lon: number, date: Date): number {
  const s = directionSoleil(date);
  const phi = (lat * Math.PI) / 180, lambda = (lon * Math.PI) / 180 + gstime(date);
  const zenith = [Math.cos(phi) * Math.cos(lambda), Math.cos(phi) * Math.sin(lambda), Math.sin(phi)];
  return (Math.asin(zenith[0] * s[0] + zenith[1] * s[1] + zenith[2] * s[2]) * 180) / Math.PI;
}

/** Le satellite (position en km, repère équatorial) est-il éclairé par le Soleil ? */
export function auSoleil(p: { x: number; y: number; z: number }, date: Date): boolean {
  const s = directionSoleil(date);
  const projection = p.x * s[0] + p.y * s[1] + p.z * s[2];
  if (projection > 0) return true; // du côté jour
  const ecart = Math.hypot(p.x - projection * s[0], p.y - projection * s[1], p.z - projection * s[2]);
  return ecart > RAYON_TERRE_KM; // hors du cylindre d'ombre
}

/** Hauteur et azimut (degrés) du satellite vu depuis le lieu, et sa position (km). */
export function vise(sat: Satellite, lat: number, lon: number, date: Date) {
  const r = propagate(sat.satrec, date);
  if (!r || typeof r.position !== "object" || !r.position) return null;
  const p = r.position;
  if (![p.x, p.y, p.z].every(Number.isFinite)) return null;
  const angles = ecfToLookAngles(
    { latitude: (lat * Math.PI) / 180, longitude: (lon * Math.PI) / 180, height: 0 },
    eciToEcf(p, gstime(date)),
  );
  return { hauteur: (angles.elevation * 180) / Math.PI, azimut: (angles.azimuth * 180) / Math.PI, position: p };
}

/**
 * Les passages au-dessus du lieu entre `depuis` et `depuis + dureeMin`.
 * Un passage compte s'il monte à plus de `hauteurMin` degrés.
 */
export function passages(
  sats: Satellite[], lat: number, lon: number, depuis: number, dureeMin = 24 * 60, hauteurMin = 10, pasS = 20,
): Passage[] {
  const liste: Passage[] = [];
  for (const sat of sats) {
    let enCours: { debut: number; depuis: string; max: number; heureMax: number; posMax: { x: number; y: number; z: number } } | null = null;
    let dernier: { t: number; azimut: number } | null = null;
    for (let t = depuis; t <= depuis + dureeMin * 60_000; t += pasS * 1000) {
      const v = vise(sat, lat, lon, new Date(t));
      if (!v) break;
      if (v.hauteur > 0) {
        if (!enCours) enCours = { debut: t, depuis: pointCardinal(v.azimut), max: v.hauteur, heureMax: t, posMax: v.position };
        else if (v.hauteur > enCours.max) { enCours.max = v.hauteur; enCours.heureMax = t; enCours.posMax = v.position; }
        dernier = { t, azimut: v.azimut };
      } else if (enCours && dernier) {
        if (enCours.max >= hauteurMin) {
          const date = new Date(enCours.heureMax);
          liste.push({
            id: sat.id, nom: sat.nom, debut: enCours.debut, heureMax: enCours.heureMax, fin: dernier.t,
            hauteurMax: Math.round(enCours.max), depuis: enCours.depuis, vers: pointCardinal(dernier.azimut),
            visible: hauteurSoleil(lat, lon, date) < -6 && auSoleil(enCours.posMax, date),
          });
        }
        enCours = null;
        dernier = null;
      }
    }
  }
  return liste.sort((a, b) => a.debut - b.debut);
}

/** Le nom court affiché dans les alertes. */
export function nomCourt(nom: string): string {
  if (/^ISS/.test(nom)) return "L'ISS";
  if (/^(CSS|TIANHE)/.test(nom)) return "La station chinoise Tiangong";
  if (/^HST|HUBBLE/.test(nom)) return "Hubble";
  return nom;
}

/** Texte de l'alerte : « L'ISS passe au-dessus de toi dans 6 min… ». */
export function messagePassage(p: Passage, maintenant: number): { titre: string; corps: string } {
  const minutes = Math.max(0, Math.round((p.debut - maintenant) / 60_000));
  const heure = new Date(p.heureMax).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
  return {
    titre: `🛰 ${nomCourt(p.nom)} passe ${minutes > 0 ? `dans ${minutes} min` : "maintenant"}`,
    corps: p.visible
      ? `Visible à l'œil nu : arrive du ${p.depuis}, monte à ${p.hauteurMax}° vers ${heure}, repart vers le ${p.vers}.`
      : `Passe au-dessus de toi (pas visible à l'œil nu) : arrive du ${p.depuis}, monte à ${p.hauteurMax}° vers ${heure}, repart vers le ${p.vers}.`,
  };
}
