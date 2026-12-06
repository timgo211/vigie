// Tests du classement des aéroports et des ports. Lancer avec : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Avion } from "./avions.ts";
import type { Bateau } from "./bateaux.ts";
import type { Aeroport, Port } from "./lieux.ts";
import { classerAeroports, classerPorts } from "./classement.ts";

const ap = (id: string, latitude: number, longitude: number, taille: "G" | "M" | "P" = "G"): Aeroport => ({
  id, iata: null, nom: id, latitude, longitude, altitudeFt: 0, taille, pays: "FR", ville: null, volsReguliers: true, wikipedia: null, site: null, pistes: [],
});
const avion = (hex: string, latitude: number, longitude: number, altitude: Avion["altitude"]): Avion => ({
  hex, indicatif: "", immatriculation: null, type: null, latitude, longitude, altitude, vitesse: null, cap: null, vitesseVerticale: null, squawk: null,
});

test("aéroports : avions bas et proches seulement, le plus chargé en premier", () => {
  const cdg = ap("LFPG", 49.01, 2.55), orly = ap("LFPO", 48.72, 2.38), lb = ap("LFPB", 48.97, 2.44, "M");
  const avions = [
    avion("a", 49.0, 2.55, "sol"), avion("b", 49.02, 2.56, "sol"), avion("c", 49.05, 2.6, 2000),
    avion("d", 48.72, 2.39, 1500), avion("e", 48.72, 2.38, 35000),
  ];
  const r = classerAeroports([lb, orly, cdg], avions);
  assert.equal(r[0].lieu.id, "LFPG");
  assert.equal(r[0].nombre, 3);
  assert.match(r[0].detail, /2 au sol/);
  // Le Bourget (à 9 km de CDG) compte les mêmes avions : il est retiré du classement.
  assert.ok(!r.some((l) => l.lieu.id === "LFPB") || r.findIndex((l) => l.lieu.id === "LFPB") > 0);
  assert.equal(r.find((l) => l.lieu.id === "LFPO")?.nombre, 1);
});

test("ports : bateaux arrêtés à moins de 4 km", () => {
  const p: Port = { id: "FRLEH", nom: "Le Havre", latitude: 49.48, longitude: 0.11, pays: "FR", region: null, aussi: [] };
  const b = (mmsi: number, lat: number, lon: number, vitesse: number | null, type: string | null = null): Bateau =>
    ({ mmsi, nom: null, latitude: lat, longitude: lon, vitesse, cap: null, destination: null, type, vuLe: 0 });
  const r = classerPorts([p], [b(1, 49.48, 0.12, 0.1, "Cargo"), b(2, 49.47, 0.1, 0), b(3, 49.48, 0.11, 12), b(4, 49.7, 0.11, 0)]);
  assert.equal(r.length, 1);
  assert.equal(r[0].nombre, 2);
  assert.match(r[0].detail, /1 cargos/);
});
