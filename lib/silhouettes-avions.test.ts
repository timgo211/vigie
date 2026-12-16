import { test } from "node:test";
import assert from "node:assert/strict";
import { ECHELLE_FORME, FORMES_AVION, formeAvion, imageAvion } from "./silhouettes-avions.ts";

test("forme selon le type OACI", () => {
  const cas: Record<string, string> = {
    A388: "quadri", B744: "quadri", B748: "quadri", A343: "quadri", A400: "quadri",
    B77W: "gros", B789: "gros", A333: "gros", A359: "gros", B763: "gros",
    A320: "ligne", A20N: "ligne", B738: "ligne", B38M: "ligne", A21N: "ligne", B752: "ligne",
    CRJ9: "regional", E190: "regional", E75L: "regional",
    AT76: "turboprop", DH8D: "turboprop", C130: "turboprop", PC12: "turboprop",
    F2TH: "affaires", C56X: "affaires", GLF6: "affaires", GLEX: "affaires", PC24: "affaires",
    C172: "leger", P28A: "leger", DR40: "leger", SR22: "leger",
    GLID: "planeur", RFAL: "chasse", F16: "chasse", MIR2: "chasse",
    EC35: "helico", H135: "helico", AS50: "helico", R44: "helico", A139: "helico",
  };
  for (const [type, forme] of Object.entries(cas)) assert.equal(formeAvion({ type }), forme, type);
});

test("type inconnu : la catégorie ADS-B décide", () => {
  assert.equal(formeAvion({ type: "XXXX", plus: { categorie: "A7" } }), "helico");
  assert.equal(formeAvion({ type: null, plus: { categorie: "A1" } }), "leger");
  assert.equal(formeAvion({ type: null, plus: { categorie: "A5" } }), "gros");
  assert.equal(formeAvion({ type: null, plus: { categorie: "A3" } }), "ligne");
  assert.equal(formeAvion({ type: null, plus: { categorie: "B1" } }), "planeur");
  assert.equal(formeAvion({ type: null }), "ligne");
});

test("le type précis l'emporte sur la catégorie (sauf hélicoptère A7)", () => {
  assert.equal(formeAvion({ type: "A388", plus: { categorie: "A3" } }), "quadri");
  assert.equal(formeAvion({ type: "A320", plus: { categorie: "A7" } }), "helico");
});

test("tailles : du plus petit au plus grand, chaque forme a une image", () => {
  assert.ok(ECHELLE_FORME.leger < ECHELLE_FORME.ligne);
  assert.ok(ECHELLE_FORME.ligne < ECHELLE_FORME.gros);
  assert.ok(ECHELLE_FORME.gros < ECHELLE_FORME.quadri);
  for (const f of FORMES_AVION) assert.equal(imageAvion(f), `avion-${f}`);
});
