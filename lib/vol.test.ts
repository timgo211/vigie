import { test } from "node:test";
import assert from "node:assert/strict";
import { convertirAdsbdb, convertirTrace, minutesRestantes, orthodromie } from "./vol.ts";
import { distanceKm } from "./distance.ts";

test("convertirAdsbdb lit compagnie, aéroports et photo", () => {
  const infos = convertirAdsbdb({
    response: {
      aircraft: { manufacturer: "Airbus", type: "A319 112", registered_owner: "Lufthansa", url_photo: "https://x/p.jpg", url_photo_thumbnail: "https://x/t.jpg" },
      flightroute: {
        airline: { name: "Air France" },
        origin: { iata_code: "CDG", icao_code: "LFPG", name: "Charles de Gaulle", municipality: "Paris", latitude: 49.0128, longitude: 2.55 },
        destination: { iata_code: "BER", name: "Berlin Brandenburg", latitude: 52.35, longitude: 13.49 },
      },
    },
  });
  assert.equal(infos.compagnie, "Air France");
  assert.equal(infos.depart?.iata, "CDG");
  assert.equal(infos.arrivee?.nom, "Berlin Brandenburg");
  assert.equal(infos.modele, "Airbus A319 112");
  assert.equal(infos.miniature, "https://x/t.jpg");
});

test("convertirAdsbdb supporte une réponse « inconnu »", () => {
  const infos = convertirAdsbdb({ response: "unknown aircraft" });
  assert.equal(infos.depart, null);
  assert.equal(infos.modele, null);
});

test("convertirTrace garde seulement la dernière étape", () => {
  const points = convertirTrace({
    trace: [
      [0, 48.0, 2.0, 1000, 100, 0, 0],
      [10, 48.1, 2.1, 1000, 100, 0, 0],
      [3600, 49.0, 3.0, 500, 100, 0, 2], // nouvelle étape
      [3610, 49.1, 3.1, 800, 100, 0, 0],
    ],
  });
  assert.deepEqual(points, [[3.0, 49.0], [3.1, 49.1]]);
});

test("orthodromie part du départ et finit à l'arrivée", () => {
  const a = { latitude: 49, longitude: 2.5 };
  const b = { latitude: 52.35, longitude: 13.49 };
  const points = orthodromie(a, b, 10);
  assert.equal(points.length, 11);
  assert.ok(distanceKm(a, { longitude: points[0][0], latitude: points[0][1] }) < 0.01);
  assert.ok(distanceKm(b, { longitude: points[10][0], latitude: points[10][1] }) < 0.01);
});

test("minutesRestantes", () => {
  assert.equal(minutesRestantes(463, 250), 60);
  assert.equal(minutesRestantes(100, 0), null);
});
