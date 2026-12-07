import { test } from "node:test";
import assert from "node:assert/strict";
import { adresseLiveAtc } from "./liveatc.ts";

test("adresseLiveAtc : lien de recherche LiveATC avec le code OACI", () => {
  assert.equal(adresseLiveAtc("lfpg"), "https://www.liveatc.net/search/?icao=LFPG");
  assert.equal(adresseLiveAtc(" KJFK "), "https://www.liveatc.net/search/?icao=KJFK");
  assert.equal(adresseLiveAtc("a&b"), "https://www.liveatc.net/search/?icao=A%26B");
});

import { candidatsProches, codeOaciValide, lirePageLiveAtc, raisonInterdiction } from "./liveatc.ts";
import type { Aeroport } from "./lieux.ts";

const aero = (id: string, pays: string, latitude: number, longitude: number, taille: "G" | "M" | "P" = "G"): Aeroport => ({
  id, iata: null, nom: id, latitude, longitude, altitudeFt: null, taille, pays, ville: null,
  volsReguliers: true, wikipedia: null, site: null, pistes: [],
});

test("raisonInterdiction : France et outre-mer interdits, ailleurs possible", () => {
  assert.match(raisonInterdiction("FR") ?? "", /interdit/);
  assert.match(raisonInterdiction("re") ?? "", /interdit/);
  assert.equal(raisonInterdiction("NL"), null);
  assert.equal(raisonInterdiction("US"), null);
});

test("codeOaciValide : 4 lettres seulement", () => {
  assert.equal(codeOaciValide("EHAM"), true);
  assert.equal(codeOaciValide("07FA"), false);
  assert.equal(codeOaciValide("EHA"), false);
});

test("lirePageLiveAtc : couvert, non couvert, page inconnue", () => {
  assert.equal(lirePageLiveAtc("<title>ERROR: Sorry, LFPG is not currently covered by LiveATC.net</title>"), false);
  assert.equal(lirePageLiveAtc('<a href="/hlisten.php?mount=eham_twr&icao=eham">Listen</a>'), true);
  assert.equal(lirePageLiveAtc("<html>Just a moment...</html>"), null);
});

test("candidatsProches : hors France, sans petits terrains, du plus proche au plus loin", () => {
  const cdg = aero("LFPG", "FR", 49.01, 2.55);
  const liste = [
    cdg,
    aero("LFPO", "FR", 48.72, 2.38), // France : exclu
    aero("EBBR", "BE", 50.9, 4.48),
    aero("EHAM", "NL", 52.31, 4.76),
    aero("EGLL", "GB", 51.47, -0.45),
    aero("EBXX", "BE", 50.5, 3.0, "P"), // petit : exclu
    aero("07FA", "BE", 50.5, 3.1, "M"), // pas de code OACI : exclu
    aero("KJFK", "US", 40.64, -73.78), // trop loin
  ];
  assert.deepEqual(candidatsProches(cdg, liste).map((c) => c.aeroport.id), ["EBBR", "EGLL", "EHAM"]);
});
