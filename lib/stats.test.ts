import { test } from "node:test";
import assert from "node:assert/strict";
import { DERNIERS_MAX, listeRares, noterPassages, statsVides, type Stats } from "./stats.ts";
import type { Avion } from "./avions.ts";

const ici = { latitude: 48.85, longitude: 2.35 };
const avion = (hex: string, plus: Partial<Avion> = {}): Avion => ({
  hex, indicatif: "AFR123", immatriculation: "F-GKXA", type: "A320", latitude: 48.86, longitude: 2.36,
  altitude: 12000, vitesse: 400, cap: 90, vitesseVerticale: 0, squawk: null, ...plus,
});

test("noterPassages : un A380 et un avion militaire vont dans les appareils rares", () => {
  let s = statsVides(1_000);
  s = noterPassages(s, ici, [
    avion("39c4a1", { type: "A388", indicatif: "AFR22", immatriculation: "F-HPJA" }),
    avion("3b7a1c", { type: "A320" }),
    avion("3ff001", { type: "C130", indicatif: "CTM1234", immatriculation: null }),
  ], [], [], 2_000);
  const rares = listeRares(s);
  assert.deepEqual(rares.map((r) => r.hex).sort(), ["39c4a1", "3ff001"]);
  const a380 = s.rares!["39c4a1"];
  assert.equal(a380.raison, "Airbus A380");
  assert.equal(a380.immat, "F-HPJA");
  assert.equal(a380.compagnie, "AFR");
  assert.equal(a380.passages, 1);
  assert.equal(s.rares!["3ff001"].raison, "Transport militaire français");
  // Revu 7 h plus tard : 2e passage, la première date reste.
  s = noterPassages(s, ici, [avion("39c4a1", { type: "A388", indicatif: "AFR22", immatriculation: "F-HPJA" })], [], [], 2_000 + 7 * 3_600_000);
  assert.equal(s.rares!["39c4a1"].passages, 2);
  assert.equal(s.rares!["39c4a1"].premier, 2_000);
  assert.equal(listeRares(s)[0].hex, "39c4a1", "le plus récent en tête");
  // Trop loin (plus de 25 km) : pas compté.
  const loin = noterPassages(statsVides(), ici, [avion("39c4a2", { type: "A388", latitude: 50 })], [], []);
  assert.equal(listeRares(loin).length, 0);
});

test("noterPassages : derniers passages (10 au plus, sans doublon) et code hex des records", () => {
  let s = statsVides(0);
  for (let i = 0; i < 14; i++) s = noterPassages(s, ici, [avion(`a0000${i.toString(16)}`, { altitude: 10000 + i * 100 })], [], [], 1_000 + i);
  assert.equal(s.derniers!.length, DERNIERS_MAX);
  assert.equal(s.derniers![0].hex, "a0000d", "le dernier vu en tête");
  assert.equal(s.records.plusHaut?.hex, "a0000d");
  assert.equal(s.derniers![0].type, "A320");
  s = noterPassages(s, ici, [avion("a00005")], [], [], 1_000 + 8 * 3_600_000);
  assert.equal(s.derniers![0].hex, "a00005");
  assert.equal(new Set(s.derniers!.map((x) => x.hex)).size, s.derniers!.length, "pas de doublon");
});

test("noterPassages : stats enregistrées avant l'ajout des appareils rares", () => {
  const anciennes = { depuis: 0, vus: {}, avions: 0, bateaux: 0, trains: 0, compagnies: {}, types: {}, records: {} } as Stats;
  const s = noterPassages(anciennes, ici, [avion("39c4a1", { type: "A388" })], [], [], 5);
  assert.equal(listeRares(s).length, 1);
  assert.equal(s.derniers!.length, 1);
  assert.equal(listeRares(anciennes).length, 0);
});
