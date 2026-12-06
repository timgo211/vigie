// Bateaux d'exemple, utilisés quand AIS_DEMO=1 (sans connexion à Open Waters).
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

/** Détails et trajet d'exemple d'un bateau (mode démo, sans réseau). */
export function navireExemple(mmsi: number): { infos: import("./navire.ts").InfosNavire; trace: [number, number][] } {
  const b = bateauxExemple().find((x) => x.mmsi === mmsi);
  const trace: [number, number][] = b
    ? Array.from({ length: 12 }, (_, i) => [b.longitude - (12 - i) * 0.02, b.latitude - (12 - i) * 0.006])
    : [];
  return {
    infos: {
      pavillon: "🇫🇷 FR", indicatifRadio: "FABC", imo: 9123456, longueur: 185, largeur: 30, tirantEau: 6.5,
      destination: b?.destination ?? null, eta: Date.now() + 5 * 3600_000, pres: "Le Havre",
      anneeConstruction: 2004, proprietaire: "Brittany Ferries", portAttache: "Morlaix", photo: null,
      statut: "En route (moteur)", vuLe: Date.now() - 20_000, premiereFois: Date.parse("2019-03-01"), jauge: 33_000,
      portEnLourd: 6_000, constructeur: "Van der Giessen", exploitant: "Brittany Ferries", anciensNoms: ["NORMANDIE EXPRESS"], wikipedia: null,
    },
    trace,
  };
}
