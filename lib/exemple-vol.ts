// Détails d'un vol d'exemple (mode démo, sans réseau).
import { avionsExemple } from "./exemple.ts";
import type { InfosVol } from "./vol.ts";

export function volExemple(hex: string): { infos: InfosVol; trace: [number, number][] } {
  const avion = avionsExemple().ac.find((a) => a.hex === hex);
  const lat = avion?.lat ?? 48.9;
  const lon = avion?.lon ?? 2.4;
  // Un trajet "fait" qui arrive depuis le sud-ouest jusqu'à la position actuelle.
  const trace: [number, number][] = Array.from({ length: 20 }, (_, i) => [lon - (19 - i) * 0.05, lat - (19 - i) * 0.03]);
  return {
    infos: {
      compagnie: "Air France",
      depart: { iata: "BOD", icao: "LFBD", nom: "Bordeaux-Mérignac", ville: "Bordeaux", pays: "France", latitude: 44.8283, longitude: -0.7156 },
      arrivee: { iata: "BER", icao: "EDDB", nom: "Berlin Brandenburg", ville: "Berlin", pays: "Germany", latitude: 52.3514, longitude: 13.4939 },
      modele: "Airbus A320 214",
      proprietaire: "Air France",
      photo: null,
      miniature: null,
    },
    trace,
  };
}
