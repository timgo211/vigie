// Tests des données trains. Lancer avec : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  alertesDeLaGare, categorie, codeUIC, departsDeLaGare, estRoutier, garesDansZone, lireCSV, lireFluxTempsReel, lireGares, numeroTrain,
} from "./trains.ts";
import { alertesExemple, gtfsExemple, tripUpdatesExemple } from "./exemple-trains.ts";

const maintenant = Date.parse("2026-12-06T10:00:00Z");

test("lit les identifiants SNCF", () => {
  assert.equal(codeUIC("StopPoint:OCETGV INOUI-87391003"), "87391003");
  assert.equal(codeUIC("StopArea:OCE87391003"), "87391003");
  assert.equal(codeUIC("autre"), null);
  assert.equal(categorie("StopPoint:OCETGV INOUI-87391003"), "TGV INOUI");
  assert.equal(categorie("StopPoint:OCETrain TER-87391003"), "TER");
  assert.equal(categorie("StopPoint:OCECar TER-87720045"), "Car TER");
  assert.equal(estRoutier("Car TER"), true);
  assert.equal(estRoutier("TER"), false);
  assert.equal(numeroTrain("OCESN8601F1234567:2026-12-06"), "8601");
});

test("lit un CSV avec guillemets et virgules", () => {
  const lignes = lireCSV('a,b\r\n"x, y","il dit ""oui"""\n1,2\n');
  assert.deepEqual(lignes, [{ a: "x, y", b: 'il dit "oui"' }, { a: "1", b: "2" }]);
});

test("lit les gares du zip GTFS", () => {
  const gares = lireGares(gtfsExemple());
  assert.equal(gares.size, 4);
  // La halte routière (desservie seulement par des cars TER) n'est pas une gare.
  assert.equal(gares.has("87720045"), false);
  // Une gare desservie par des trains et des cars reste une gare.
  assert.equal(gares.has("87393009"), true);
  assert.deepEqual(gares.get("87391003"), { uic: "87391003", nom: "Paris Montparnasse", latitude: 48.84, longitude: 2.3195 });
  const zone = { latMin: 48.5, latMax: 49, lonMin: 2, lonMax: 2.5 };
  assert.deepEqual(garesDansZone(gares.values(), zone).map((g) => g.uic).sort(), ["87391003", "87393009"]);
});

test("calcule les départs d'une gare avec retards et suppressions", () => {
  const gares = lireGares(gtfsExemple());
  const flux = lireFluxTempsReel(tripUpdatesExemple(maintenant));
  const departs = departsDeLaGare(flux, "87391003", gares, maintenant);
  assert.equal(departs.length, 2);
  // Le TER (prévu à +5 min) passe avant le TGV (prévu à +10 min, parti à +20 avec 10 min de retard).
  assert.deepEqual(departs[0], {
    numero: "16753", categorie: "TER", destination: "Chartres",
    heurePrevue: maintenant + 5 * 60_000, retardMin: 0, supprime: true,
  });
  assert.deepEqual(departs[1], {
    numero: "8601", categorie: "TGV INOUI", destination: "Rennes",
    heurePrevue: maintenant + 10 * 60_000, retardMin: 10, supprime: false,
  });
  // Rennes est le terminus du TGV : aucun départ.
  assert.equal(departsDeLaGare(flux, "87571000", gares, maintenant).length, 0);
});

test("trouve les alertes d'une gare (directes ou via ses trains)", () => {
  const trajets = lireFluxTempsReel(tripUpdatesExemple(maintenant));
  const alertes = lireFluxTempsReel(alertesExemple(maintenant));
  assert.deepEqual(alertesDeLaGare(alertes, trajets, "87391003"), [
    { titre: "Train supprimé : panne de matériel", description: "Le TER 16753 ne circulera pas." },
  ]);
  assert.deepEqual(alertesDeLaGare(alertes, trajets, "87571000"), [
    { titre: "Travaux en gare de Rennes", description: null },
  ]);
  assert.deepEqual(alertesDeLaGare(alertes, trajets, "87394007").length, 1); // Chartres : via le TER supprimé
});
