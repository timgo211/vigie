// Avions d'exemple, utilisés quand ADSB_DEMO=1.
// Ils permettent de tester l'application sans accès à adsb.lol.
// Les avions bougent un peu à chaque appel pour simuler le direct.

import type { AvionBrut } from "./avions.ts";

const BASE: AvionBrut[] = [
  { hex: "39856a", flight: "AFR1234 ", r: "F-HBNA", t: "A320", lat: 48.95, lon: 2.45, alt_baro: 12000, gs: 320, track: 45 },
  { hex: "3c6444", flight: "DLH4AB  ", r: "D-AIZA", t: "A20N", lat: 48.7, lon: 2.1, alt_baro: 35000, gs: 460, track: 200 },
  { hex: "4ca7b5", flight: "RYR77XY ", r: "EI-DCL", t: "B738", lat: 49.1, lon: 2.0, alt_baro: 24000, gs: 410, track: 300 },
  { hex: "3944ef", flight: "", r: "F-GXYZ", t: "C172", lat: 48.6, lon: 2.6, alt_baro: 2500, gs: 95, track: 120 },
  { hex: "398561", flight: "AFR66   ", r: "F-GSQA", t: "B77W", lat: 49.0, lon: 2.55, alt_baro: "ground", gs: 0, track: 270 },
];

export function avionsExemple(): { ac: AvionBrut[] } {
  const secondes = Date.now() / 1000;
  return {
    ac: BASE.map((a) => {
      const vitesse = a.gs ?? 0;
      const cap = ((a.track ?? 0) * Math.PI) / 180;
      // Distance parcourue en degrés, très approximative (pour la démo seulement).
      const deplacement = ((vitesse / 3600) * (secondes % 600)) / 60;
      return {
        ...a,
        lat: (a.lat ?? 0) + Math.cos(cap) * deplacement,
        lon: (a.lon ?? 0) + Math.sin(cap) * deplacement,
      };
    }),
  };
}
