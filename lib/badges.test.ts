import { test } from "node:test";
import assert from "node:assert/strict";
import { badges, type ObsBadge } from "./badges.ts";

const o = (date: string, genre: ObsBadge["genre"], libelle: string, details = "", lat: number | null = 48.85, lon: number | null = 2.35, photo: unknown = null): ObsBadge =>
  ({ date: new Date(date).getTime(), genre, libelle, details, latitude: lat, longitude: lon, photo });

test("badges : carnet vide, rien d'obtenu", () => {
  assert.ok(badges([]).every((b) => !b.obtenu && b.progres === 0));
});

test("badges : premier pas, touche-à-tout, géant, nuit, voyageur", () => {
  const liste = [
    o("2026-12-01T23:30:00", "avion", "AFR22", "Airbus A380"),
    o("2026-12-02T12:00:00", "bateau", "BELLE ILE", "", 43.3, 5.37), // Marseille
    o("2026-12-03T12:00:00", "train", "TGV 6201", "", null, null, new Blob([])),
  ];
  const b = Object.fromEntries(badges(liste, new Date("2026-12-04T12:00:00").getTime()).map((x) => [x.id, x]));
  assert.equal(b.premier.obtenu, true);
  assert.equal(b.touche.obtenu, true);
  assert.equal(b.geant.obtenu, true);
  assert.equal(b.nuit.obtenu, true);
  assert.equal(b.voyageur.obtenu, true); // Paris-Marseille
  assert.equal(b.dix.progres, 3);
  assert.equal(b.photo.progres, 1);
  assert.equal(b.semaine.progres, 3); // semaine du lundi 30/11
});
