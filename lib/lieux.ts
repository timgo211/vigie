// Aéroports et ports affichés sur la carte, avec ce qui se passe autour.
//
// Les listes viennent de données ouvertes, transformées une fois pour toutes
// par scripts/donnees-lieux.mjs dans public/donnees/ :
// - aéroports et pistes : OurAirports (domaine public) ;
// - ports : UN/LOCODE des Nations unies (licence ODC-PDDL).
// Ce fichier ne contient que la logique (testable sans réseau).
import type { Avion } from "./avions.ts";
import type { Bateau } from "./bateaux.ts";
import { distanceKm } from "./distance.ts";
import { capVers } from "./vol.ts";

export type Piste = { nom: string; longueurM: number; revetement: string };

export type Aeroport = {
  /** Code OACI (4 lettres) ou identifiant OurAirports. */
  id: string;
  iata: string | null;
  nom: string;
  latitude: number;
  longitude: number;
  altitudeFt: number | null;
  /** G = grand, M = moyen, P = petit (avec vols réguliers). */
  taille: "G" | "M" | "P";
  pays: string;
  ville: string | null;
  volsReguliers: boolean;
  wikipedia: string | null;
  site: string | null;
  pistes: Piste[];
};

export type Port = {
  /** Code UN/LOCODE, ex. FRLEH (Le Havre). */
  id: string;
  nom: string;
  latitude: number;
  longitude: number;
  pays: string;
  region: string | null;
  /** Autres usages du lieu : aéroport, gare, route… (d'après le code de fonction). */
  aussi: string[];
};

type LigneAeroport = [string, string, string, number, number, number | null, "G" | "M" | "P", string, string, 0 | 1, string, string, [string, number, string][]];
type LignePort = [string, string, number, number, string, string, string];

/** Lit public/donnees/aeroports.json (format compact, voir scripts/donnees-lieux.mjs). */
export function convertirAeroports(lignes: unknown): Aeroport[] {
  if (!Array.isArray(lignes)) return [];
  return (lignes as LigneAeroport[]).map((l) => ({
    id: l[0], iata: l[1] || null, nom: l[2], latitude: l[3], longitude: l[4], altitudeFt: l[5],
    taille: l[6], pays: l[7], ville: l[8] || null, volsReguliers: l[9] === 1,
    wikipedia: l[10] || null, site: l[11] || null,
    pistes: (l[12] ?? []).map(([nom, longueurM, revetement]) => ({ nom, longueurM, revetement })),
  }));
}

const FONCTIONS: Record<number, string> = { 2: "gare", 3: "route", 4: "aéroport", 5: "poste", 6: "multimodal" };

/** Lit public/donnees/ports.json. */
export function convertirPorts(lignes: unknown): Port[] {
  if (!Array.isArray(lignes)) return [];
  return (lignes as LignePort[]).map((l) => ({
    id: l[0], nom: l[1], latitude: l[2], longitude: l[3], pays: l[4], region: l[5] || null,
    aussi: [...(l[6] ?? "")].map((c, i) => (c !== "-" && FONCTIONS[i + 1] ? FONCTIONS[i + 1] : "")).filter(Boolean),
  }));
}

/** Revêtements de piste courants, en clair. */
export function revetementEnClair(code: string): string {
  const c = code.toUpperCase();
  if (c.startsWith("ASP") || c.includes("ASPH")) return "asphalte";
  if (c.startsWith("CON")) return "béton";
  if (c.startsWith("PEM")) return "béton et asphalte";
  if (c.startsWith("GRS") || c.startsWith("GRASS") || c.startsWith("TURF")) return "herbe";
  if (c.startsWith("GRV") || c.startsWith("GRAVEL")) return "gravier";
  if (c.startsWith("DIRT") || c.startsWith("SAND")) return "terre";
  if (c.startsWith("WATER")) return "eau";
  return code.toLowerCase() || "inconnu";
}

/** Ce que fait un avion près d'un aéroport. */
export type MouvementAvion = "au sol" | "à l'atterrissage" | "au décollage" | "à proximité";
export type AvionPres = { avion: Avion; distance: number; mouvement: MouvementAvion };

/** Avions à moins de `rayonKm` et sous 12 000 ft : au sol, en approche, au départ. */
export function avionsPresDe(aeroport: Aeroport, avions: Avion[], rayonKm = 40): AvionPres[] {
  return avions
    .map((avion) => ({ avion, distance: distanceKm(aeroport, avion) }))
    .filter(({ avion, distance }) => distance <= rayonKm && (avion.altitude === "sol" || (typeof avion.altitude === "number" && avion.altitude < 12_000)))
    .map(({ avion, distance }): AvionPres => {
      let mouvement: MouvementAvion = "à proximité";
      if (avion.altitude === "sol") mouvement = "au sol";
      else if ((avion.vitesseVerticale ?? 0) <= -300) mouvement = "à l'atterrissage";
      else if ((avion.vitesseVerticale ?? 0) >= 300) mouvement = "au décollage";
      return { avion, distance, mouvement };
    })
    .sort((a, b) => a.distance - b.distance);
}

/** Ce que fait un navire près d'un port. */
export type MouvementNavire = "à quai ou au mouillage" | "en approche" | "au départ";
export type NavirePres = { bateau: Bateau; distance: number; mouvement: MouvementNavire };

/** Écart entre deux caps, de 0 à 180°. */
function ecartCap(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** Navires à moins de `rayonKm` du port : arrêtés, qui arrivent ou qui s'en vont. */
export function naviresPresDe(port: Port, bateaux: Bateau[], rayonKm = 8): NavirePres[] {
  return bateaux
    .map((bateau) => ({ bateau, distance: distanceKm(port, bateau) }))
    .filter(({ distance }) => distance <= rayonKm)
    .map(({ bateau, distance }): NavirePres => {
      if ((bateau.vitesse ?? 0) < 1 || bateau.cap === null) return { bateau, distance, mouvement: "à quai ou au mouillage" };
      // Cap tourné vers le port (à 90° près) : il arrive.
      const versLePort = capVers(bateau, port);
      return { bateau, distance, mouvement: ecartCap(bateau.cap, versLePort) <= 90 ? "en approche" : "au départ" };
    })
    .sort((a, b) => a.distance - b.distance);
}

/** Nom d'un pays en français à partir de son code (FR → France). */
export function nomPays(code: string): string {
  try {
    return new Intl.DisplayNames(["fr"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}
