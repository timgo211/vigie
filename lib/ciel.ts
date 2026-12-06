// Mode « ce que je vois » : tu pointes le téléphone vers le ciel, Vigie dit
// quel avion est dans cette direction. Ce fichier ne contient que les calculs.
import type { Avion } from "./avions.ts";
import { distanceKm, type Point } from "./distance.ts";
import { capVers } from "./vol.ts";

const RAD = Math.PI / 180;
const RAYON_TERRE_KM = 6371;

/**
 * Où regarde l'appareil photo arrière, d'après l'orientation du téléphone
 * (angles alpha, bêta, gamma du navigateur, alpha mesuré depuis le nord).
 * azimut : 0 = nord, 90 = est. élévation : 0 = horizon, 90 = juste au-dessus.
 */
export function directionTelephone(alpha: number, beta: number, gamma: number): { azimut: number; elevation: number } {
  const [a, b, g] = [alpha * RAD, beta * RAD, gamma * RAD];
  const [cA, sA, cB, sB, cG, sG] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(g), Math.sin(g)];
  // L'axe qui sort de l'écran (vers toi), dans le repère est / nord / haut.
  const zx = cG * sA * sB + cA * sG;
  const zy = sA * sG - cA * cG * sB;
  const zz = cB * cG;
  // L'appareil photo arrière regarde dans le sens opposé.
  const [vx, vy, vz] = [-zx, -zy, -zz];
  const azimut = (Math.atan2(vx, vy) / RAD + 360) % 360;
  const elevation = Math.asin(Math.max(-1, Math.min(1, vz))) / RAD;
  return { azimut, elevation };
}

/** Direction (azimut, élévation) et distance d'un avion vu depuis `moi`. */
export function positionDansLeCiel(moi: Point, avion: Avion): { azimut: number; elevation: number; distanceKm: number } | null {
  if (typeof avion.altitude !== "number") return null;
  const d = distanceKm(moi, avion);
  const hauteurKm = (avion.altitude * 0.3048) / 1000;
  // La Terre est ronde : au loin, l'avion paraît un peu plus bas.
  const chute = (d * d) / (2 * RAYON_TERRE_KM);
  const elevation = Math.atan2(hauteurKm - chute, Math.max(d, 0.01)) / RAD;
  return { azimut: capVers(moi, avion), elevation, distanceKm: Math.sqrt(d * d + hauteurKm * hauteurKm) };
}

/** Écart signé entre deux azimuts, de -180 à 180. */
export function ecartAzimut(vers: number, depuis: number): number {
  return ((vers - depuis + 540) % 360) - 180;
}

export type AvionVu = { avion: Avion; azimut: number; elevation: number; distanceKm: number; dx: number; dy: number; ecart: number };

/** Les avions visibles dans le champ (en degrés), avec leur décalage par rapport au centre. */
export function avionsDansLeChamp(moi: Point, avions: Avion[], regard: { azimut: number; elevation: number }, champ = 60): AvionVu[] {
  const vus: AvionVu[] = [];
  for (const avion of avions) {
    const p = positionDansLeCiel(moi, avion);
    if (!p || p.elevation < -2) continue;
    const dx = ecartAzimut(p.azimut, regard.azimut);
    const dy = p.elevation - regard.elevation;
    if (Math.abs(dx) > champ / 2 || Math.abs(dy) > champ / 2) continue;
    vus.push({ avion, ...p, dx, dy, ecart: Math.hypot(dx, dy) });
  }
  return vus.sort((a, b) => a.ecart - b.ecart);
}
