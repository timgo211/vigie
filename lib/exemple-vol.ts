// Détails d'un vol d'exemple (mode démo, sans réseau).
import type { InfosVol } from "./vol.ts";

export function volExemple(): InfosVol {
  return {
    compagnie: "Air France",
    depart: { iata: "BOD", icao: "LFBD", nom: "Bordeaux-Mérignac", ville: "Bordeaux", pays: "France", latitude: 44.8283, longitude: -0.7156 },
    arrivee: { iata: "BER", icao: "EDDB", nom: "Berlin Brandenburg", ville: "Berlin", pays: "Germany", latitude: 52.3514, longitude: 13.4939 },
    modele: "Airbus A320 214",
    proprietaire: "Air France",
    paysProprietaire: "France",
    photo: null,
    miniature: null,
  };
}
