import { test } from "node:test";
import assert from "node:assert/strict";
import { filtrerAvions, filtrerBateaux, filtrerTrains, filtresActifs, lireFiltres, SANS_FILTRE, valeursDistinctes } from "./filtres.ts";
import type { Avion } from "./avions.ts";
import type { Bateau } from "./bateaux.ts";
import type { Train } from "./trains-monde.ts";

const avion = (indicatif: string, type: string | null, categorie?: string, militaire?: boolean) =>
  ({ hex: indicatif, indicatif, type, plus: { categorie, militaire } }) as unknown as Avion;

test("filtre par compagnie, type d'appareil et genre", () => {
  const liste = [avion("AFR123", "A320", "A3"), avion("EZY45", "A319", "A3"), avion("FGABC", "C172", "A1"), avion("CTM01", "A400", "A5", true)];
  assert.deepEqual(filtrerAvions(liste, { ...SANS_FILTRE, compagnie: "afr" }).map((a) => a.indicatif), ["AFR123"]);
  assert.deepEqual(filtrerAvions(liste, { ...SANS_FILTRE, typeAvion: "a3" }).map((a) => a.indicatif), ["AFR123", "EZY45"]);
  assert.deepEqual(filtrerAvions(liste, { ...SANS_FILTRE, genreAvion: "leger" }).map((a) => a.indicatif), ["FGABC"]);
  assert.deepEqual(filtrerAvions(liste, { ...SANS_FILTRE, genreAvion: "militaire" }).map((a) => a.indicatif), ["CTM01"]);
  assert.equal(filtrerAvions(liste, SANS_FILTRE), liste);
});

test("filtre bateaux et trains par type", () => {
  const bateaux = [{ mmsi: 1, type: "Cargo" }, { mmsi: 2, type: "Pêche" }] as Bateau[];
  assert.deepEqual(filtrerBateaux(bateaux, { ...SANS_FILTRE, typeBateau: "Pêche" }).map((b) => b.mmsi), [2]);
  const trains = [{ id: "a", genre: "Grande vitesse" }, { id: "b", genre: "Régional" }] as Train[];
  assert.deepEqual(filtrerTrains(trains, { ...SANS_FILTRE, typeTrain: "Régional" }).map((t) => t.id), ["b"]);
});

test("lireFiltres nettoie, filtresActifs détecte, valeursDistinctes trie", () => {
  assert.deepEqual(lireFiltres(null), SANS_FILTRE);
  assert.equal(lireFiltres({ genreAvion: "fusée" }).genreAvion, "tous");
  assert.equal(filtresActifs(SANS_FILTRE), false);
  assert.equal(filtresActifs({ ...SANS_FILTRE, typeTrain: "Régional" }), true);
  assert.deepEqual(valeursDistinctes(["Pêche", null, "Cargo", "Pêche"]), ["Cargo", "Pêche"]);
});

import { codeCompagnie, compterValeurs } from "./filtres.ts";

test("codeCompagnie : AFR1234 → AFR, pas les immatriculations", () => {
  assert.equal(codeCompagnie("AFR1234"), "AFR");
  assert.equal(codeCompagnie("ezy34xb"), "EZY");
  assert.equal(codeCompagnie("FGKAB"), null);
  assert.equal(codeCompagnie(""), null);
});

test("compterValeurs : du plus fréquent au plus rare, sans vides", () => {
  assert.deepEqual(compterValeurs(["A320", null, "B738", "A320", undefined, ""]), [["A320", 2], ["B738", 1]]);
});

test("optionsCompletes : toutes les options, même à 0, avec le nombre visible", async () => {
  const { optionsCompletes, debutDe, TYPES_BATEAU, compterGenres } = await import("./filtres.ts");
  const o = optionsCompletes(TYPES_BATEAU, ["Cargo", "Cargo", "Pêche", null, "Inconnu-X"]);
  assert.equal(o.length, TYPES_BATEAU.length + 1, "toutes les options + la valeur inconnue");
  assert.deepEqual(o[0], ["Cargo", 2]);
  assert.ok(o.some(([v, n]) => v === "Voilier" && n === 0));
  assert.ok(o.some(([v, n]) => v === "Inconnu-X" && n === 1));
  // Regroupement par début : « Falcon 9 Block 5 » compte dans « Falcon 9 ».
  const f = optionsCompletes(["Falcon 9", "Electron"], ["Falcon 9 Block 5", "Falcon 9 Block 5", "Electron"], debutDe);
  assert.deepEqual(f, [["Falcon 9", 2], ["Electron", 1]]);
  assert.equal(optionsCompletes(["A", "B"], []).every(([, n]) => n === 0), true);
  assert.equal(compterGenres([]).tous, 0);
});

test("filtres bus/tram séparés des trains, bateau sans type = Autre", async () => {
  const { filtrerTrains, filtrerBateaux, SANS_FILTRE, lireFiltres } = await import("./filtres.ts");
  const t = [{ id: "a", genre: "Régional" }, { id: "b", genre: "Bus", urbain: true }, { id: "c", genre: "Tram", urbain: true }] as never[];
  assert.deepEqual(filtrerTrains(t, { ...SANS_FILTRE, typeUrbain: "Tram" }).map((x: { id: string }) => x.id), ["a", "c"]);
  assert.deepEqual(filtrerTrains(t, { ...SANS_FILTRE, typeTrain: "Régional" }).map((x: { id: string }) => x.id), ["a", "b", "c"]);
  assert.equal(filtrerBateaux([{ type: null }, { type: "Cargo" }] as never[], { ...SANS_FILTRE, typeBateau: "Autre" }).length, 1);
  assert.equal(lireFiltres({ typeUrbain: "Bus" }).typeUrbain, "Bus");
  assert.equal(lireFiltres({}).typeUrbain, "");
});
