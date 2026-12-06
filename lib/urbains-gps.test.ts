// Tests des bus et trams GPS. Lancer avec : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { convertirPositions, lireInfosReseau, reseauxDansZone, RESEAUX_GPS } from "./urbains-gps.ts";
import { fluxExemple, gtfsExemple } from "./exemple-urbains-gps.ts";

const montpellier = { latMin: 43.55, latMax: 43.67, lonMin: 3.8, lonMax: 3.95 };

test("reseauxDansZone trouve la TaM à Montpellier, pas à Paris", () => {
  assert.equal(reseauxDansZone(montpellier)[0]?.id, "tam");
  assert.equal(reseauxDansZone({ latMin: 48.8, latMax: 48.9, lonMin: 2.3, lonMax: 2.4 }).length, 0);
});

test("convertirPositions donne ligne, genre, destination et cap", () => {
  const maintenant = Date.now();
  const v = convertirPositions(fluxExemple(maintenant), RESEAUX_GPS[0], lireInfosReseau(gtfsExemple()), montpellier, maintenant);
  assert.equal(v.length, 3);
  const tram1 = v.find((x) => x.id === "gps-tam-2041")!;
  assert.equal(tram1.nom, "Tramway 1");
  assert.equal(tram1.vers, "Odysseum");
  assert.equal(tram1.urbain, true);
  assert.equal(tram1.cap, 10);
  assert.equal(tram1.vitesseKmh, 29);
  assert.equal(v.find((x) => x.id === "gps-tam-2102")!.cap, null); // pas de cap annoncé
  assert.equal(v.find((x) => x.id === "gps-tam-651")!.genre, "Bus");
});

test("convertirPositions ignore les véhicules hors zone et les positions trop vieilles", () => {
  const maintenant = Date.now();
  assert.equal(convertirPositions(fluxExemple(maintenant), RESEAUX_GPS[0], null, { latMin: 0, latMax: 1, lonMin: 0, lonMax: 1 }, maintenant).length, 0);
  assert.equal(convertirPositions(fluxExemple(maintenant - 10 * 60_000), RESEAUX_GPS[0], null, montpellier, maintenant).length, 0);
  // Sans GTFS : le numéro de ligne du flux sert de nom.
  assert.equal(convertirPositions(fluxExemple(maintenant), RESEAUX_GPS[0], null, montpellier, maintenant)[0].nom, "Bus 1");
});
