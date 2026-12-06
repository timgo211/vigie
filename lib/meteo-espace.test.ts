// Tests de la météo de l'espace. Lancer avec : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { activite, auroreIci, kpActuel, kpMaxPrevu, latitudeAurore, lireAurores } from "./meteo-espace.ts";

test("Kp actuel et prévu", () => {
  const minute = [{ time_tag: "2026-12-06T07:01:00", kp_index: 2, estimated_kp: 1.67 }, { time_tag: "2026-12-06T07:02:00", kp_index: 1, estimated_kp: 1.33 }];
  assert.deepEqual(kpActuel(minute), { kp: 1.3, date: Date.parse("2026-12-06T07:02:00Z") });
  const prevu = [
    { time_tag: "2026-12-06T00:00:00", kp: 3.0, observed: "observed" },
    { time_tag: "2026-12-06T09:00:00", kp: 5.67, observed: "predicted" },
    { time_tag: "2026-12-08T09:00:00", kp: 8, observed: "predicted" },
  ];
  assert.equal(kpMaxPrevu(prevu, Date.parse("2026-12-06T08:00:00Z")), 5.7);
});

test("aurores", () => {
  const { points, date } = lireAurores({ "Forecast Time": "2026-12-06T08:00:00Z", coordinates: [[0, -90, 5], [350, 68, 40], [2, 49, 12]] });
  assert.deepEqual(points, [[-10, 68, 40], [2, 49, 12]]);
  assert.equal(date, Date.parse("2026-12-06T08:00:00Z"));
  assert.equal(auroreIci(points, 48.6, 2.4), 12);
  assert.equal(auroreIci(points, 40, 2), 0);
  assert.equal(activite(5.3), "orage faible (G1)");
  assert.equal(latitudeAurore(7), 49);
});
