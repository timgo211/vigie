// Tests de la lecture des données Open Waters. Lancer avec : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { convertirOpenWaters, limiterZone, surface } from "./openwaters.ts";

test("convertit un point GeoJSON en bateau", () => {
  const [b] = convertirOpenWaters({
    features: [{
      geometry: { type: "Point", coordinates: [-3.1, 47.3] },
      properties: { mmsi: 227000001, kind: "vessel", name: "BELLE ILE ", type: 60, cog: 80, sog: 12.5, heading: 82, seen: "2026-12-06T08:00:00Z" },
    }],
  });
  assert.deepEqual(b, {
    mmsi: 227000001, nom: "BELLE ILE", latitude: 47.3, longitude: -3.1, vitesse: 12.5,
    cap: 82, destination: null, type: "Passagers", vuLe: Date.parse("2026-12-06T08:00:00Z"),
  });
});

test("ignore ce qui n'est pas un navire et les points incomplets", () => {
  const bateaux = convertirOpenWaters({
    features: [
      { geometry: { coordinates: [0, 0] }, properties: { mmsi: 1, kind: "aton" } },
      { properties: { mmsi: 2 } },
      { geometry: { coordinates: [1, 2] }, properties: { mmsi: 3 } },
    ],
  }, 5000);
  assert.deepEqual(bateaux.map((b) => b.mmsi), [3]);
  assert.equal(bateaux[0].cap, null);
  assert.equal(bateaux[0].vuLe, 5000);
});

test("lit une date en secondes", () => {
  const [b] = convertirOpenWaters({ features: [{ geometry: { coordinates: [1, 2] }, properties: { mmsi: 3, seen: 1_800_000_000 } }] });
  assert.equal(b.vuLe, 1_800_000_000_000);
});

test("réduit une zone trop grande autour de son centre", () => {
  const grande = { latMin: 40, latMax: 52, lonMin: -6, lonMax: 10 }; // 192 degrés carrés
  const reduite = limiterZone(grande);
  assert.ok(surface(reduite) <= 100);
  assert.ok(Math.abs((reduite.latMin + reduite.latMax) / 2 - 46) < 1e-9);
  assert.ok(Math.abs((reduite.lonMin + reduite.lonMax) / 2 - 2) < 1e-9);
  const petite = { latMin: 46, latMax: 48, lonMin: -4, lonMax: -2 };
  assert.deepEqual(limiterZone(petite), petite);
});
