// Tests de la conversion des données. Lancer avec : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { convertirAvions, nettoyerIndicatif } from "./avions.ts";
import { avionsExemple } from "./exemple.ts";

test("convertit un avion complet", () => {
  const [avion] = convertirAvions({
    ac: [{ hex: "abc123", flight: "AFR12  ", r: "F-ABCD", t: "A320", lat: 48, lon: 2, alt_baro: 10000, gs: 300, track: 90, baro_rate: -640, squawk: "1000" }],
  });
  assert.deepEqual(avion, {
    hex: "abc123",
    indicatif: "AFR12",
    immatriculation: "F-ABCD",
    type: "A320",
    latitude: 48,
    longitude: 2,
    altitude: 10000,
    vitesse: 300,
    cap: 90,
    vitesseVerticale: -640,
    squawk: "1000",
  });
});

test("ignore les avions sans position et gère le sol", () => {
  const avions = convertirAvions({
    ac: [{ hex: "a" }, { hex: "b", lat: 1, lon: 2, alt_baro: "ground" }],
  });
  assert.equal(avions.length, 1);
  assert.equal(avions[0].altitude, "sol");
  assert.equal(avions[0].indicatif, "");
});

test("accepte une réponse vide", () => {
  assert.deepEqual(convertirAvions({}), []);
});

test("nettoie l'indicatif tapé", () => {
  assert.equal(nettoyerIndicatif(" afr 1234 "), "AFR1234");
});

test("les données d'exemple se convertissent", () => {
  assert.equal(convertirAvions(avionsExemple()).length, 5);
});
