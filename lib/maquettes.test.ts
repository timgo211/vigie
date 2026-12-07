import { test } from "node:test";
import assert from "node:assert/strict";
import { agrandissement, couleurLigne, genreAvion, genreBateau, genreRoulant, LONGUEUR, maquette, pieces, styleCockpit } from "./maquettes.ts";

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

test("bus, tram, métro, RER et train ont chacun leur maquette", () => {
  assert.equal(genreRoulant({ genre: "Bus", urbain: true }), "bus");
  assert.equal(genreRoulant({ genre: "Tram", urbain: true }), "tram");
  assert.equal(genreRoulant({ genre: "Métro", urbain: true }), "metro");
  assert.equal(genreRoulant({ genre: "Train de banlieue" }), "rer");
  assert.equal(genreRoulant({ genre: "Grande vitesse" }), "train");
  assert.equal(styleCockpit("bus"), "train");
  // Longueur réelle de chaque maquette (du point le plus en arrière au plus en avant).
  const longueur = (g: Parameters<typeof pieces>[0]) => {
    const ys = pieces(g, "#f00").flatMap((p) => p.forme.map(([, y]) => y));
    return Math.max(...ys) - Math.min(...ys);
  };
  for (const g of ["bus", "tram", "metro", "rer"] as const) assert.ok(Math.abs(longueur(g) - LONGUEUR[g]) < 3, `${g} : ${longueur(g)} m`);
  // Formes différentes : un bus est trapu, un tram a un pantographe, un RER a deux étages.
  const hauteur = (g: Parameters<typeof pieces>[0]) => Math.max(...pieces(g, "#f00").map((p) => p.haut));
  assert.ok(hauteur("bus") < 3.6 && hauteur("tram") > 4.5 && hauteur("rer") > 4.2);
  // La couleur de la ligne est bien utilisée.
  assert.ok(pieces("metro", "#123456").some((p) => p.couleur === "#123456"));
});

test("couleur de ligne lue dans les horaires", () => {
  assert.equal(couleurLigne("FFCD00"), "#ffcd00");
  assert.equal(couleurLigne("#00a88f"), "#00a88f");
  assert.equal(couleurLigne(""), null);
  assert.equal(couleurLigne("rouge"), null);
  assert.equal(couleurLigne(undefined), null);
});
