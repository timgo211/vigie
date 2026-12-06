import { test } from "node:test";
import assert from "node:assert/strict";
import { bruitEstime, noterSurvols, bilanSurvols, lireJournal, couleurBruit } from "./survols.ts";
import type { Avion } from "./avions.ts";

const ici = { latitude: 43.6, longitude: 3.9 };
const avion = (hex: string, altitude: Avion["altitude"], dLat = 0): Avion => ({
  hex, indicatif: "AFR1", immatriculation: null, type: "A320", latitude: 43.6 + dLat, longitude: 3.9,
  altitude, vitesse: 150, cap: 0, vitesseVerticale: 0, squawk: null,
});

test("bruitEstime : plus bas = plus fort, borné", () => {
  assert.equal(bruitEstime(984, 0), 90); // 300 m à la verticale
  assert.ok(bruitEstime(2000, 0) > bruitEstime(8000, 0));
  assert.ok(bruitEstime(0, 0) <= 110);
  assert.ok(bruitEstime(40000, 50) >= 30);
});

test("noterSurvols : bas et proche seulement, une fois par heure", () => {
  const t = 1_000_000_000_000;
  let j = noterSurvols([], ici, [avion("a", 3000), avion("haut", 30000), avion("loin", 2000, 1), avion("sol", "sol")], t);
  assert.equal(j.length, 1);
  assert.equal(j[0][1], "a");
  const meme = noterSurvols(j, ici, [avion("a", 3000)], t + 60_000);
  assert.equal(meme, j, "rien de neuf : même objet");
  j = noterSurvols(j, ici, [avion("a", 3000)], t + 2 * 3_600_000);
  assert.equal(j.length, 2, "revu après une heure");
  const vieux = noterSurvols(j, ici, [], t + 31 * 86_400_000);
  assert.equal(vieux.length, 0, "plus de 30 jours : effacé");
});

test("bilanSurvols : heures chargées, nuit, bruit", () => {
  const h = (heure: number, db: number) => [heure * 3_600_000, "x" + heure + db, 2000, 1, db, 0, 0] as [number, string, number, number, number, number, number];
  const j = [h(8, 70), h(8, 60), h(8, 50), h(18, 80), h(18, 60), h(23, 55)];
  const b = bilanSurvols(j, (ms) => Math.floor(ms / 3_600_000) % 24);
  assert.equal(b.total, 6);
  assert.deepEqual(b.heuresChargees, [8, 18, 23]);
  assert.equal(b.parHeure[8], 3);
  assert.equal(b.nuit, 1);
  assert.equal(b.partBruyants, 33);
  assert.equal(b.plusBruyants[0][4], 80);
  assert.equal(bilanSurvols([]).bruitMoyen, null);
});

test("lireJournal et couleurBruit", () => {
  assert.deepEqual(lireJournal("x"), []);
  assert.equal(lireJournal([[1, "a", 1, 1, 1, 1, 1], [1, 2]]).length, 1);
  assert.equal(couleurBruit(80), "#d7263d");
  assert.equal(couleurBruit(40), "#2e9e5b");
});
