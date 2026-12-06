import { test } from "node:test";
import assert from "node:assert/strict";
import { convertirDetail, convertirTrace, corrigerAnnee, drapeau } from "./navire.ts";

test("drapeau transforme un code pays en emoji", () => {
  assert.equal(drapeau("fr"), "🇫🇷 FR");
  assert.equal(drapeau(undefined), null);
});

test("convertirDetail préfère le registre et calcule les dimensions AIS", () => {
  const infos = convertirDetail({
    properties: { flag: "MT", callsign: " 9HA ", to_bow: 150, to_stern: 50, to_port: 15, to_starboard: 17, draught: 0, eta: "2026-12-07T08:00:00Z", particulars: { year_built: 2010 } },
  }, Date.parse("2026-12-06T12:00:00Z"));
  assert.equal(infos.indicatifRadio, "9HA");
  assert.equal(infos.longueur, 200);
  assert.equal(infos.largeur, 32);
  assert.equal(infos.tirantEau, null);
  assert.equal(infos.anneeConstruction, 2010);
  assert.equal(infos.eta, Date.parse("2026-12-07T08:00:00Z"));
  assert.equal(convertirDetail({ properties: { length: 80, particulars: { length: 82 } } }).longueur, 82);
});

test("convertirTrace garde seulement une ligne valide", () => {
  assert.deepEqual(convertirTrace({ geometry: { type: "LineString", coordinates: [[1, 2], [3, 4], ["x"]] } }), [[1, 2], [3, 4]]);
  assert.deepEqual(convertirTrace({ geometry: { type: "Point", coordinates: [1, 2] } }), []);
  assert.deepEqual(convertirTrace(null), []);
});

test("corrigerAnnee remet l'heure d'arrivée AIS dans la bonne année", () => {
  const maintenant = Date.parse("2026-12-06T12:00:00Z");
  assert.equal(corrigerAnnee(Date.parse("2001-12-08T12:00:00Z"), maintenant), Date.parse("2026-12-08T12:00:00Z"));
  assert.equal(corrigerAnnee(Date.parse("2001-01-03T06:00:00Z"), maintenant), Date.parse("2027-01-03T06:00:00Z"));
});
