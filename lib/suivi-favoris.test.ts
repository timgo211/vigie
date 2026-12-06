import { test } from "node:test";
import assert from "node:assert/strict";
import { comparerFavoris, etatAvion, etatBateau, lireEtats } from "./suivi-favoris.ts";
import { dansHeureCalme, lireCalme, versMinutes, versTexte } from "./calme.ts";

test("états des avions et des bateaux", () => {
  assert.equal(etatAvion("ground", 10), "sol");
  assert.equal(etatAvion(35000, 450), "vol");
  assert.equal(etatAvion(100, 20), "sol");
  assert.equal(etatAvion(undefined, 0), null);
  assert.equal(etatBateau(0.2, 0), "arret");
  assert.equal(etatBateau(12, 0), "route");
  assert.equal(etatBateau(8, 5), "arret");
  assert.equal(etatBateau(1.5, 0), null);
});

test("décollage et départ d'un favori", () => {
  const avant = { "a-abc": "sol", "b-123": "arret", "a-def": "vol" } as const;
  const { messages, etats } = comparerFavoris({ ...avant }, {
    "a-abc": { etat: "vol", libelle: "AFR12" },
    "b-123": { etat: "route", libelle: "BELEM" },
    "a-def": null,
  });
  assert.deepEqual(messages.map((m) => m.titre), ["⭐ AFR12 a décollé", "⭐ BELEM est parti"]);
  assert.deepEqual(etats, { "a-abc": "vol", "b-123": "route", "a-def": "vol" });
  // Premier état connu : pas d'alerte.
  assert.equal(comparerFavoris({}, { "a-abc": { etat: "vol", libelle: "X" } }).messages.length, 0);
  assert.deepEqual(lireEtats({ "a-abc": "vol", "x": "vol", "b-1": "nage" }), { "a-abc": "vol" });
});

test("heure calme, y compris quand elle passe minuit", () => {
  const nuit = { debut: versMinutes("22:00"), fin: versMinutes("07:00"), fuseau: "Europe/Paris" };
  // 23:30 à Paris en hiver = 22:30 UTC.
  assert.equal(dansHeureCalme(nuit, new Date("2026-12-06T22:30:00Z")), true);
  assert.equal(dansHeureCalme(nuit, new Date("2026-12-06T12:00:00Z")), false);
  assert.equal(dansHeureCalme(nuit, new Date("2026-12-07T05:30:00Z")), true);
  assert.equal(dansHeureCalme(null), false);
  assert.equal(versTexte(1320), "22:00");
  assert.equal(lireCalme({ debut: 2000, fin: 1 }), null);
  assert.equal(lireCalme({ debut: 1320, fin: 420, fuseau: "Europe/Paris" })?.fin, 420);
});
