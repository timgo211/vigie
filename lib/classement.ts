// Classement des aéroports et des ports les plus chargés, dans la zone affichée
// et en ce moment (d'après les avions et les bateaux reçus en direct).
// - Aéroport : avions au sol ou sous 3 000 pieds, à moins de 15 km.
// - Port : bateaux presque arrêtés (moins de 1 nœud), à moins de 4 km.
// Ce fichier ne contient que la logique (testable sans réseau).
import type { Avion } from "./avions.ts";
import type { Bateau } from "./bateaux.ts";
import { distanceKm } from "./distance.ts";
import type { Aeroport, Port } from "./lieux.ts";

export type LigneClassement<T> = { lieu: T; nombre: number; detail: string };

const RAYON_AEROPORT_KM = 15;
const ALTITUDE_MAX_FT = 3000;
const RAYON_PORT_KM = 4;

/** Petite grille pour ne pas comparer chaque avion à chaque aéroport. */
function grille<T extends { latitude: number; longitude: number }>(liste: T[], pasDeg = 0.5): Map<string, T[]> {
  const g = new Map<string, T[]>();
  for (const x of liste) {
    const cle = `${Math.floor(x.latitude / pasDeg)},${Math.floor(x.longitude / pasDeg)}`;
    (g.get(cle) ?? g.set(cle, []).get(cle)!).push(x);
  }
  return g;
}

function voisins<T>(g: Map<string, T[]>, lat: number, lon: number, pasDeg = 0.5): T[] {
  const i = Math.floor(lat / pasDeg), j = Math.floor(lon / pasDeg);
  const r: T[] = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) r.push(...(g.get(`${i + a},${j + b}`) ?? []));
  return r;
}

export function classerAeroports(aeroports: Aeroport[], avions: Avion[], max = 10): LigneClassement<Aeroport>[] {
  const bas = avions.filter((a) => a.altitude === "sol" || (typeof a.altitude === "number" && a.altitude < ALTITUDE_MAX_FT));
  const g = grille(bas);
  const lignes: LigneClassement<Aeroport>[] = [];
  for (const ap of aeroports) {
    const proches = voisins(g, ap.latitude, ap.longitude).filter((a) => distanceKm(ap, a) <= RAYON_AEROPORT_KM);
    if (proches.length === 0) continue;
    const auSol = proches.filter((a) => a.altitude === "sol").length;
    lignes.push({ lieu: ap, nombre: proches.length, detail: `${auSol} au sol, ${proches.length - auSol} en approche ou au départ` });
  }
  // À égalité, le plus grand aéroport d'abord (un avion est souvent entre deux aérodromes).
  const rang = { G: 0, M: 1, P: 2 };
  return dedoublonner(lignes.sort((a, b) => b.nombre - a.nombre || rang[a.lieu.taille] - rang[b.lieu.taille]), max);
}

export function classerPorts(ports: Port[], bateaux: Bateau[], max = 10): LigneClassement<Port>[] {
  const arretes = bateaux.filter((b) => b.vitesse !== null && b.vitesse < 1);
  const g = grille(arretes);
  const lignes: LigneClassement<Port>[] = [];
  for (const p of ports) {
    const proches = voisins(g, p.latitude, p.longitude).filter((b) => distanceKm(p, b) <= RAYON_PORT_KM);
    if (proches.length === 0) continue;
    const cargos = proches.filter((b) => /cargo|pétrolier|tanker/i.test(b.type ?? "")).length;
    lignes.push({ lieu: p, nombre: proches.length, detail: cargos ? `dont ${cargos} cargos ou pétroliers` : "à quai ou au mouillage" });
  }
  return dedoublonner(lignes.sort((a, b) => b.nombre - a.nombre), max);
}

/** Deux lieux voisins comptent les mêmes véhicules : on garde le premier (le mieux classé) à moins de 5 km. */
function dedoublonner<T extends { latitude: number; longitude: number }>(lignes: LigneClassement<T>[], max: number): LigneClassement<T>[] {
  const garde: LigneClassement<T>[] = [];
  for (const l of lignes) {
    if (garde.some((g) => distanceKm(g.lieu, l.lieu) < 5)) continue;
    garde.push(l);
    if (garde.length >= max) break;
  }
  return garde;
}
