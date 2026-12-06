import { test } from "node:test";
import assert from "node:assert/strict";
import { escales, noterPosition, trajetsEntreEscales, type Carnet, type PointDate } from "./carnet.ts";

test("le carnet regroupe les positions en trajets", () => {
  let c: Carnet = {};
  const t0 = Date.UTC(2026, 11, 6, 10);
  c = noterPosition(c, "a-1", "AFR1", [2, 48], t0, { depuis: "CDG", vers: "NCE" });
  c = noterPosition(c, "a-1", "AFR1", [2.1, 48], t0 + 60_000);
  c = noterPosition(c, "a-1", "AFR1", [2.1, 48], t0 + 30_000 + 60_000); // même endroit, moins d'1 min : rien
  assert.equal(c["a-1"].trajets.length, 1);
  assert.equal(c["a-1"].trajets[0].points.length, 2);
  assert.equal(c["a-1"].trajets[0].depuis, "CDG");
  // Après une longue pause : nouveau trajet, en tête de liste.
  c = noterPosition(c, "a-1", "AFR1", [7, 43], t0 + 5 * 3600_000);
  assert.equal(c["a-1"].trajets.length, 2);
  assert.deepEqual(c["a-1"].trajets[0].points, [[7, 43]]);
});

test("escales et trajets d'un bateau", () => {
  const h = 3600_000, t0 = Date.UTC(2026, 11, 1);
  const points: PointDate[] = [];
  const vitesses: number[] = [];
  // En route 3 h, à quai 5 h (près du Havre), en route 3 h.
  for (let i = 0; i <= 6; i++) { points.push([-1 + i * 0.1, 49.5, t0 + i * 0.5 * h]); vitesses.push(12); }
  for (let i = 1; i <= 10; i++) { points.push([-0.4, 49.5, t0 + 3 * h + i * 0.5 * h]); vitesses.push(0.1); }
  for (let i = 1; i <= 6; i++) { points.push([-0.4 + i * 0.1, 49.6, t0 + 8 * h + i * 0.5 * h]); vitesses.push(12); }
  const liste = escales(points, vitesses, [{ nom: "Le Havre", latitude: 49.48, longitude: -0.35 }]);
  assert.equal(liste.length, 1);
  assert.equal(liste[0].lieu, "Le Havre");
  const trajets = trajetsEntreEscales(points, liste);
  assert.equal(trajets.length, 2);
  assert.equal(trajets[0].depuis, "Le Havre"); // le plus récent d'abord
  assert.equal(trajets[1].vers, "Le Havre");
});
