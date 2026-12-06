// Résumé de ce qui passe autour d'un point, pour le widget Android.
import type { Avion } from "./avions.ts";
import type { Bateau } from "./bateaux.ts";
import type { Train } from "./trains-monde.ts";
import { autourDe, formaterDistance, type Point } from "./distance.ts";

export type Resume = { avions: number; bateaux: number; trains: number; titre: string; detail: string };

export function resumeAutour(centre: Point & { rayonKm: number }, avions: Avion[], bateaux: Bateau[], trains: Train[]): Resume {
  const a = autourDe(avions.filter((x) => x.altitude !== "sol"), centre, centre.rayonKm);
  const b = autourDe(bateaux, centre, centre.rayonKm);
  const t = autourDe(trains, centre, centre.rayonKm);
  const titre = `✈ ${a.length}   ⛴ ${b.length}   🚆 ${t.length}`;
  const plus = a[0];
  const detail = plus
    ? `Le plus proche : ${plus.indicatif || plus.immatriculation || plus.hex} à ${formaterDistance(plus.distance)}${typeof plus.altitude === "number" ? `, ${Math.round(plus.altitude * 0.3048).toLocaleString("fr-FR")} m` : ""}`
    : "Aucun avion en vol dans les 25 km.";
  return { avions: a.length, bateaux: b.length, trains: t.length, titre, detail };
}
