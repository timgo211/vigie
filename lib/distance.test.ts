// Tests des calculs de distance. Lancer avec : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { autourDe, cercle, distanceKm, formaterDistance } from "./distance.ts";
import { chercherBateaux, type Bateau } from "./bateaux.ts";

const paris = { latitude: 48.8566, longitude: 2.3522 };
const lyon = { latitude: 45.764, longitude: 4.8357 };

test("distance Paris – Lyon d'environ 392 km", () => {
  assert.ok(Math.abs(distanceKm(paris, lyon) - 392) < 3);
});

test("autourDe filtre et trie par distance", () => {
  const elements = [
    { id: "loin", latitude: 45.764, longitude: 4.8357 },
    { id: "pres", latitude: 48.86, longitude: 2.36 },
    { id: "moyen", latitude: 48.95, longitude: 2.45 },
  ];
  assert.deepEqual(autourDe(elements, paris, 50).map((e) => e.id), ["pres", "moyen"]);
});

test("le cercle est fermé et à la bonne distance", () => {
  const anneau = cercle(paris, 10).geometry.coordinates[0];
  assert.deepEqual(anneau[0], anneau[anneau.length - 1]);
  const [lon, lat] = anneau[16];
  assert.ok(Math.abs(distanceKm(paris, { latitude: lat, longitude: lon }) - 10) < 0.2);
});

test("formate les distances", () => {
  assert.equal(formaterDistance(0.8), "800 m");
  assert.equal(formaterDistance(12.44), "12,4 km");
});

test("cherche les bateaux par nom ou MMSI", () => {
  const b = (mmsi: number, nom: string | null): Bateau => ({
    mmsi, nom, latitude: 0, longitude: 0, vitesse: null, cap: null, destination: null, type: null, vuLe: 0,
  });
  const liste = [b(227000001, "BELLE ILE"), b(227000002, "ILE DE SEIN"), b(227000003, null)];
  assert.deepEqual(chercherBateaux(liste, "ile").map((x) => x.mmsi), [227000002, 227000001]);
  assert.deepEqual(chercherBateaux(liste, "227000003").map((x) => x.mmsi), [227000003]);
  assert.deepEqual(chercherBateaux(liste, "i"), []);
});
