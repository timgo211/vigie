// Résumé de ce qui passe autour d'un point, pour le widget Android.
import type { Avion } from "./avions.ts";
import type { Bateau } from "./bateaux.ts";
import type { Train } from "./trains-monde.ts";
import { autourDe, formaterDistance, type Point } from "./distance.ts";

/** Un avion proche, pour la montre : nom, distance (km), altitude (m) et type. */
export type Proche = { nom: string; distanceKm: number; altitudeM: number | null; type: string | null };
export type Resume = { avions: number; bateaux: number; trains: number; titre: string; detail: string; proches: Proche[] };

export function resumeAutour(centre: Point & { rayonKm: number }, avions: Avion[], bateaux: Bateau[], trains: Train[]): Resume {
  const a = autourDe(avions.filter((x) => x.altitude !== "sol"), centre, centre.rayonKm);
  const b = autourDe(bateaux, centre, centre.rayonKm);
  const t = autourDe(trains, centre, centre.rayonKm);
  const titre = `✈ ${a.length}   ⛴ ${b.length}   🚆 ${t.length}`;
  const plus = a[0];
  const detail = plus
    ? `Le plus proche : ${plus.indicatif || plus.immatriculation || plus.hex} à ${formaterDistance(plus.distance)}${typeof plus.altitude === "number" ? `, ${Math.round(plus.altitude * 0.3048).toLocaleString("fr-FR")} m` : ""}`
    : "Aucun avion en vol dans les 25 km.";
  // Les 5 avions les plus proches (pour l'appli montre).
  const proches = a.slice(0, 5).map((x) => ({
    nom: x.indicatif || x.immatriculation || x.hex,
    distanceKm: Math.round(x.distance * 10) / 10,
    altitudeM: typeof x.altitude === "number" ? Math.round(x.altitude * 0.3048) : null,
    type: x.type,
  }));
  return { avions: a.length, bateaux: b.length, trains: t.length, titre, detail, proches };
}
