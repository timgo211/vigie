import { test } from "node:test";
import assert from "node:assert/strict";
import { agrandissement, genreAvion, genreBateau, maquette, styleCockpit } from "./maquettes.ts";

test("genre d'avion selon la catégorie et le type", () => {
  assert.equal(genreAvion({ type: "A320" }), "ligne");
  assert.equal(genreAvion({ type: "C172" }), "leger");
  assert.equal(genreAvion({ type: "EC35" }), "helico");
  assert.equal(genreAvion({ type: "XXXX", plus: { categorie: "A7" } }), "helico");
  assert.equal(genreAvion({ type: null, plus: { categorie: "A1" } }), "leger");
});

test("genre de bateau et style de cockpit", () => {
  assert.equal(genreBateau({ type: "Voilier" }), "voilier");
  assert.equal(genreBateau({ type: "Pétrolier" }), "cargo");
  assert.equal(genreBateau({ type: null }), "bateau");
  assert.equal(styleCockpit("ligne", "A20N"), "airbus");
  assert.equal(styleCockpit("ligne", "B738"), "boeing");
  assert.equal(styleCockpit("ligne", "E190"), "ligne");
  assert.equal(styleCockpit("cargo"), "passerelle");
});

test("la maquette est tournée selon le cap et posée à la bonne hauteur", () => {
  const nord = maquette("ligne", 2, 48, 0, 1000, 1, "#f00");
  const est = maquette("ligne", 2, 48, 90, 1000, 1, "#f00");
  // Le nez du fuselage (point le plus en avant) : au nord pour cap 0, à l'est pour cap 90.
  const nez = (f: GeoJSON.Feature<GeoJSON.Polygon>) => f.geometry.coordinates[0][3];
  assert.ok(nez(nord[0])[1] > 48 && Math.abs(nez(nord[0])[0] - 2) < 1e-4);
  assert.ok(nez(est[0])[0] > 2 && Math.abs(nez(est[0])[1] - 48) < 1e-4);
  assert.equal(nord[0].properties?.bas, 1000);
  assert.equal(nord[0].properties?.haut, 1004);
});

test("agrandie quand on dézoome, taille réelle quand on zoome", () => {
  assert.ok(agrandissement("ligne", 8, 48) > 50);
  assert.equal(agrandissement("ligne", 19, 48), 1);
});
