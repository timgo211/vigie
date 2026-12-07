import { test } from "node:test";
import assert from "node:assert/strict";
import { ajouterPositions, convertirAdsbdb, minutesRestantes, OUBLI_HISTORIQUE_MS, orthodromie, type Historique, capVers, routeCoherente } from "./vol.ts";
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

test("routeCoherente repère une route annoncée fausse (DLH35N près de Genève, cap 222°, NCE → MUC)", () => {
  const nice = { latitude: 43.665, longitude: 7.215 };
  const munich = { latitude: 48.354, longitude: 11.786 };
  const avion = { latitude: 46.45, longitude: 6.0, cap: 222 };
  assert.equal(routeCoherente(avion, nice, munich), false);
  // Le même avion qui vole vers Munich : route crédible.
  assert.equal(routeCoherente({ ...avion, latitude: 45.5, longitude: 8.5, cap: 35 }, nice, munich), true);
  // Pas d'arrivée connue : rien à juger.
  assert.equal(routeCoherente(avion, nice, null), true);
});

test("capVers donne le nord et l'est", () => {
  assert.ok(Math.abs(capVers({ latitude: 0, longitude: 0 }, { latitude: 10, longitude: 0 }) - 0) < 0.01);
  assert.ok(Math.abs(capVers({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 10 }) - 90) < 0.01);
});

test("routeCoherente utilise les positions vues : EZY63TU annoncé LGW → RMU mais part de Genève vers le nord-ouest", () => {
  const lgw = { latitude: 51.148, longitude: -0.19 };
  const rmu = { latitude: 37.803, longitude: -1.125 };
  // Vu depuis Genève, monté vers le nord-ouest (vers Londres), sans cap connu.
  const trace: [number, number][] = [[6.11, 46.24], [5.95, 46.33], [5.8, 46.42], [5.65, 46.5]];
  const avion = { latitude: 46.55, longitude: 5.55, cap: null };
  assert.equal(routeCoherente(avion, lgw, rmu), true, "sans les positions, rien ne permettait de le voir");
  assert.equal(routeCoherente(avion, lgw, rmu, trace), false);
  // Avec le cap réel (~305°), c'est refusé aussi.
  assert.equal(routeCoherente({ ...avion, cap: 305 }, lgw, rmu), false);
  // Un vrai Londres → Murcie au-dessus de la France, qui descend vers le sud : accepté.
  const vrai = { latitude: 46.0, longitude: 0.4, cap: 190 };
  const traceVraie: [number, number][] = [[0.6, 47.2], [0.55, 46.9], [0.5, 46.6], [0.45, 46.3]];
  assert.equal(routeCoherente(vrai, lgw, rmu, traceVraie), true);
  // Trop peu de déplacement (moins de 15 km) : on ne juge pas sur la trace.
  assert.equal(routeCoherente(avion, lgw, rmu, [[5.6, 46.52]]), true);
});
