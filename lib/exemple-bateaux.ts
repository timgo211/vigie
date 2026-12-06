// Bateaux d'exemple, utilisés quand AIS_DEMO=1 (pas besoin de relais ni de clé).
import type { Bateau } from "./bateaux.ts";

const BASE: Omit<Bateau, "vuLe">[] = [
  { mmsi: 227000001, nom: "BELLE ILE", latitude: 49.45, longitude: 0.05, vitesse: 12, cap: 80, destination: "LE HAVRE", type: "Passagers" },
  { mmsi: 636012345, nom: "ATLANTIC STAR", latitude: 49.6, longitude: -0.4, vitesse: 15, cap: 250, destination: "ROTTERDAM", type: "Cargo" },
  { mmsi: 244123456, nom: "NORDIC SPIRIT", latitude: 49.75, longitude: 0.3, vitesse: 11, cap: 60, destination: "ANTWERP", type: "Pétrolier" },
  { mmsi: 227999888, nom: "MISTRAL", latitude: 49.35, longitude: -0.2, vitesse: 5, cap: 300, destination: null, type: "Voilier" },
  { mmsi: 227555444, nom: "PETIT MOUSSE", latitude: 49.5, longitude: -0.1, vitesse: 0, cap: null, destination: null, type: "Pêche" },
];

export function bateauxExemple(): Bateau[] {
  const minutes = (Date.now() / 60_000) % 30;
  return BASE.map((b) => {
    const angle = ((b.cap ?? 0) * Math.PI) / 180;
    const deplacement = ((b.vitesse ?? 0) * minutes) / 60 / 60; // très approximatif
    return {
      ...b,
      latitude: b.latitude + Math.cos(angle) * deplacement,
      longitude: b.longitude + Math.sin(angle) * deplacement,
      vuLe: Date.now(),
    };
  });
}
