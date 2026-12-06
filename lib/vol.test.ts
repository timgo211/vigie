import { test } from "node:test";
import assert from "node:assert/strict";
import { ajouterPositions, convertirAdsbdb, minutesRestantes, OUBLI_HISTORIQUE_MS, orthodromie, type Historique } from "./vol.ts";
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

test("ajouterPositions garde les positions et oublie les avions disparus", () => {
  const h: Historique = new Map();
  ajouterPositions(h, [{ hex: "a", latitude: 48, longitude: 2 }], 0);
  ajouterPositions(h, [{ hex: "a", latitude: 48, longitude: 2 }], 5_000); // même position : pas de doublon
  ajouterPositions(h, [{ hex: "a", latitude: 48.1, longitude: 2.1 }, { hex: "b", latitude: 1, longitude: 1 }], 10_000);
  assert.deepEqual(h.get("a")?.points, [[2, 48], [2.1, 48.1]]);
  ajouterPositions(h, [{ hex: "b", latitude: 1.1, longitude: 1 }], 10_000 + OUBLI_HISTORIQUE_MS + 1);
  assert.equal(h.has("a"), false);
  assert.equal(h.get("b")?.points.length, 2);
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
