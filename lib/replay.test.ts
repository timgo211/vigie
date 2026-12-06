// Tests du replay. Lancer avec : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Avion } from "./avions.ts";
import { ajouter, cleHeure, clesJournee, instantane, lieuReplay } from "./replay.ts";

const avion = (hex: string, latitude: number, longitude: number): Avion => ({
  hex, indicatif: "AFR1", immatriculation: null, type: null, latitude, longitude, altitude: 12000, vitesse: 400, cap: 91.6, vitesseVerticale: 0, squawk: null,
});

test("photo de la zone : seulement autour du lieu, coordonnées arrondies", () => {
  const p = instantane(1000, { latitude: 48.85, longitude: 2.35 }, 10, [avion("a", 48.851234567, 2.35), avion("b", 50, 2)], [], []);
  assert.deepEqual(p.a, [["a", 48.8512, 2.35, 92, "AFR1", 12000]]);
  assert.deepEqual(p.b, []);
});

test("clés par heure et sans doublon", () => {
  const lieu = lieuReplay({ latitude: 48.8566, longitude: 2.3522 });
  assert.equal(lieu, "48.86,2.35");
  assert.equal(cleHeure(lieu, 7_200_000 + 5), "48.86,2.35:2");
  assert.equal(clesJournee(lieu, 30 * 3_600_000).length, 25);
  const vide = { a: [], b: [], tr: [] };
  const l = ajouter(ajouter(null, { t: 100_000, ...vide }), { t: 130_000, ...vide });
  assert.equal(l.length, 1);
  assert.equal(ajouter(l, { t: 500_000, ...vide }).length, 2);
});
