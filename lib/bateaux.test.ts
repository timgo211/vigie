// Tests des outils bateaux. Lancer avec : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { bateauxDansZone, lireZone, typeDeNavire, type Bateau } from "./bateaux.ts";

test("filtre par zone et par âge", () => {
  const bateaux: Bateau[] = [
    { mmsi: 1, nom: null, latitude: 47, longitude: -3, vitesse: null, cap: null, destination: null, type: null, vuLe: 1000 },
    { mmsi: 2, nom: null, latitude: 10, longitude: 10, vitesse: null, cap: null, destination: null, type: null, vuLe: 1000 },
    { mmsi: 3, nom: null, latitude: 47, longitude: -3, vitesse: null, cap: null, destination: null, type: null, vuLe: 0 },
  ];
  const zone = { latMin: 46, latMax: 48, lonMin: -4, lonMax: -2 };
  assert.deepEqual(bateauxDansZone(bateaux, zone, 500, 1200).map((b) => b.mmsi), [1]);
});

test("lit une zone valide et refuse une zone invalide", () => {
  assert.deepEqual(lireZone(new URLSearchParams("latMin=46&latMax=48&lonMin=-4&lonMax=-2")), {
    latMin: 46, latMax: 48, lonMin: -4, lonMax: -2,
  });
  assert.equal(lireZone(new URLSearchParams("latMin=48&latMax=46&lonMin=-4&lonMax=-2")), null);
  assert.equal(lireZone(new URLSearchParams("latMin=46")), null);
});

test("traduit les types de navire", () => {
  assert.equal(typeDeNavire(72), "Cargo");
  assert.equal(typeDeNavire(37), "Plaisance");
  assert.equal(typeDeNavire(undefined), null);
});
