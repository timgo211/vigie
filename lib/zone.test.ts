import { test } from "node:test";
import assert from "node:assert/strict";
import { cercleDeZone, dansZone, lireZone } from "./zone.ts";
import { lireReglages, prochesDuLieu } from "./veille.ts";
import type { Avion } from "./avions.ts";

const carre: [number, number][] = [[2, 48], [3, 48], [3, 49], [2, 49]];

test("lireZone : 3 à 30 coins valides", () => {
  assert.equal(lireZone([[2, 48], [3, 48]]), null);
  assert.equal(lireZone([[2, 48], [3, 48], [3, 999]]), null);
  assert.equal(lireZone(carre)?.length, 4);
});

test("dansZone et cercleDeZone", () => {
  assert.equal(dansZone(48.5, 2.5, carre), true);
  assert.equal(dansZone(48.5, 3.5, carre), false);
  const c = cercleDeZone(carre);
  assert.equal(c.latitude, 48.5);
  assert.ok(c.rayonKm > 50 && c.rayonKm < 70);
});

const avion = (hex: string, lat: number, lon: number, indicatif: string, type: string): Avion => ({
  hex, indicatif, immatriculation: null, type, latitude: lat, longitude: lon, altitude: 3000, vitesse: 200, cap: 0, vitesseVerticale: 0, squawk: null,
});

test("prochesDuLieu : zone dessinée et filtres des alertes", () => {
  const r = lireReglages({ latitude: 0, longitude: 0, rayonKm: 10, zone: carre, filtresAlertes: { compagnie: "AFR" } })!;
  assert.equal(r.latitude, 48.5); // le lieu devient le centre de la zone
  const liste = [avion("a1", 48.5, 2.5, "AFR12", "A320"), avion("a2", 48.5, 2.6, "EZY3", "A320"), avion("a3", 48.5, 3.4, "AFR9", "A320")];
  assert.deepEqual(prochesDuLieu(r, liste, []).map((p) => p.id), ["a-a1"]);
});
