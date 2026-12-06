import { test } from "node:test";
import assert from "node:assert/strict";
import { astresDansLeCiel, objetsDansLeChamp } from "./ciel-espace.ts";

test("astresDansLeCiel : Soleil haut à midi l'été, sous l'horizon à minuit", () => {
  // Paris, 21 juin 2026 : midi solaire vers 13 h 50 heure d'été = 11 h 50 UTC.
  const midi = astresDansLeCiel(48.85, 2.35, new Date("2026-06-21T11:50:00Z"));
  const soleil = midi.find((a) => a.nom === "Soleil")!;
  assert.ok(soleil.elevation > 60 && soleil.elevation < 66, `élévation ${soleil.elevation}`);
  assert.ok(Math.abs(soleil.azimut - 180) < 10, `azimut ${soleil.azimut}`);
  const minuit = astresDansLeCiel(48.85, 2.35, new Date("2026-06-21T23:50:00Z"));
  assert.ok(minuit.find((a) => a.nom === "Soleil")!.elevation < 0);
  assert.equal(midi.length, 7);
});

test("objetsDansLeChamp : garde ce qui est devant, trie par écart", () => {
  const o = (nom: string, azimut: number, elevation: number) => ({ id: nom, nom, emoji: "", azimut, elevation, detail: "" });
  const vus = objetsDansLeChamp([o("devant", 5, 30), o("derriere", 180, 30), o("centre", 359, 31), o("sous", 0, -20)], { azimut: 0, elevation: 30 }, 60);
  assert.deepEqual(vus.map((v) => v.nom), ["centre", "devant"]);
  assert.equal(Math.round(vus[0].dx), -1);
});
