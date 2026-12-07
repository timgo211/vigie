import { test } from "node:test";
import assert from "node:assert/strict";
import { adresseLiveAtc } from "./liveatc.ts";

test("adresseLiveAtc : lien de recherche LiveATC avec le code OACI", () => {
  assert.equal(adresseLiveAtc("lfpg"), "https://www.liveatc.net/search/?icao=LFPG");
  assert.equal(adresseLiveAtc(" KJFK "), "https://www.liveatc.net/search/?icao=KJFK");
  assert.equal(adresseLiveAtc("a&b"), "https://www.liveatc.net/search/?icao=A%26B");
});

import { lireCatalogue, plusProchesCouverts, raisonInterdiction } from "./liveatc.ts";

test("raisonInterdiction : France et outre-mer interdits, ailleurs possible", () => {
  assert.match(raisonInterdiction("FR") ?? "", /interdit/);
  assert.match(raisonInterdiction("re") ?? "", /interdit/);
  assert.equal(raisonInterdiction("NL"), null);
  assert.equal(raisonInterdiction("US"), null);
});

const CATALOGUE = {
  generated: 1, source: "test",
  stations: [
    { icao: "EHAM", name: "Schiphol", country: "NL", lat: 52.31, lon: 4.76, feeds: [{ mount: "eham_twr", status: "up" }] },
    { icao: "LSGG", name: "Geneva", country: "CH", lat: 46.24, lon: 6.11, feeds: [{ mount: "lsgg", status: "up" }] },
    { icao: "lszh", name: null, country: "CH", lat: 47.46, lon: 8.55, feeds: [{ mount: "lszh", status: "up" }] },
    { icao: "EBXX", name: "Panne", country: "BE", lat: 50.9, lon: 4.48, feeds: [{ mount: "x", status: "down" }] },
    { icao: "KJFK", name: "JFK", country: "US", lat: 40.64, lon: -73.78, feeds: [{ mount: "kjfk", status: "up" }] },
    { icao: "BAD", name: "Sans position", feeds: [{ status: "up" }] },
  ],
};

test("lireCatalogue : garde les aéroports avec un flux en marche", () => {
  const s = lireCatalogue(CATALOGUE);
  assert.deepEqual(s.map((x) => x.icao), ["EHAM", "LSGG", "LSZH", "KJFK"]);
  assert.equal(s[2].nom, "LSZH");
  assert.deepEqual(lireCatalogue(null), []);
});

test("plusProchesCouverts : les 3 plus proches de Paris, sans New York", () => {
  const cdg = { latitude: 49.01, longitude: 2.55 };
  const p = plusProchesCouverts(lireCatalogue(CATALOGUE), cdg, "LFPG");
  assert.deepEqual(p.map((x) => x.icao), ["EHAM", "LSGG", "LSZH"]);
  assert.ok(p[0].distance > 300 && p[0].distance < 450);
  assert.deepEqual(plusProchesCouverts(lireCatalogue(CATALOGUE), { latitude: 52.31, longitude: 4.76 }, "EHAM", 1).map((x) => x.icao), ["LSZH"]);
});
