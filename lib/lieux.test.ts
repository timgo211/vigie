import { test } from "node:test";
import assert from "node:assert/strict";
import { avionsPresDe, convertirAeroports, convertirPorts, naviresPresDe, nomPays, revetementEnClair } from "./lieux.ts";
import type { Avion } from "./avions.ts";
import type { Bateau } from "./bateaux.ts";

const cdg = convertirAeroports([["LFPG", "CDG", "Paris-Charles de Gaulle", 49.0097, 2.5479, 392, "G", "FR", "Paris", 1, "", "", [["09L/27R", 4215, "CON"]]]])[0];
const havre = convertirPorts([["FRLEH", "Le Havre", 49.4833, 0.1, "FR", "76", "1234----"]])[0];

test("conversion des aéroports et des ports", () => {
  assert.equal(cdg.iata, "CDG");
  assert.equal(cdg.pistes[0].longueurM, 4215);
  assert.equal(cdg.wikipedia, null);
  assert.deepEqual(havre.aussi, ["gare", "route", "aéroport"]);
  assert.equal(revetementEnClair("CON"), "béton");
  assert.equal(nomPays("FR"), "France");
});

test("avions près d'un aéroport : au sol, à l'atterrissage, au décollage", () => {
  const a = (hex: string, lat: number, altitude: Avion["altitude"], vitesseVerticale: number | null) =>
    ({ hex, latitude: lat, longitude: 2.5479, altitude, vitesseVerticale }) as Avion;
  const liste = avionsPresDe(cdg, [a("sol", 49.01, "sol", null), a("bas", 49.1, 3000, -800), a("monte", 49.05, 4000, 1500), a("haut", 49.05, 35000, 0), a("loin", 50, 3000, 0)]);
  assert.deepEqual(liste.map((x) => [x.avion.hex, x.mouvement]), [["sol", "au sol"], ["monte", "au décollage"], ["bas", "à l'atterrissage"]]);
});

test("navires près d'un port : à quai, en approche, au départ", () => {
  const b = (mmsi: number, lon: number, vitesse: number, cap: number | null) => ({ mmsi, latitude: 49.4833, longitude: lon, vitesse, cap }) as Bateau;
  const liste = naviresPresDe(havre, [b(1, 0.1, 0, null), b(2, 0.05, 10, 90), b(3, 0.15, 10, 90), b(4, 1, 10, 90)]);
  assert.deepEqual(liste.map((x) => [x.bateau.mmsi, x.mouvement]).sort((x, y) => Number(x[0]) - Number(y[0])), [[1, "à quai ou au mouillage"], [2, "en approche"], [3, "au départ"]]);
});

test("ports.json : pas de port en pleine campagne", async () => {
  const { readFileSync } = await import("node:fs");
  const ids = new Set((JSON.parse(readFileSync("public/donnees/ports.json", "utf8")) as string[][]).map((p) => p[0]));
  // Lavigny et Monnières (Jura) : villages sans eau, marqués « port » dans l'UN/LOCODE.
  assert.equal(ids.has("FRGFV"), false);
  assert.equal(ids.has("FRUJK"), false);
  // Les vrais ports restent, en mer comme sur les fleuves.
  for (const id of ["FRLEH", "FRMRS", "FRSXB", "FRLIO", "FRPKM"]) assert.equal(ids.has(id), true, id);
});

test("ports.json : l'ancre est posée sur l'eau, pas au centre du village", async () => {
  const { readFileSync } = await import("node:fs");
  const ports = new Map((JSON.parse(readFileSync("public/donnees/ports.json", "utf8")) as [string, string, number, number][]).map((p) => [p[0], p]));
  // Auxerre : l'UN/LOCODE donne 47.8, 3.5667 (à l'ouest du centre) ; l'Yonne passe à l'est.
  const auxerre = ports.get("FRAUF")!;
  assert.ok(auxerre[3] > 3.57, `Auxerre ${auxerre[2]}, ${auxerre[3]}`);
  // Mailly-le-Château : 47.6, 3.6333 (champs au nord) ; l'Yonne passe au sud du village.
  const mailly = ports.get("FRM89")!;
  assert.ok(mailly[2] < 47.597, `Mailly ${mailly[2]}, ${mailly[3]}`);
});
