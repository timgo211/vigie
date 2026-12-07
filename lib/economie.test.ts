import { test } from "node:test";
import assert from "node:assert/strict";
import { economieActive, intervalleCarte, rechargerBateaux } from "./economie.ts";

test("economieActive : réglage, batterie faible hors charge, économie de données", () => {
  assert.equal(economieActive("oui", null, false), true);
  assert.equal(economieActive("non", { niveau: 0.05, enCharge: false }, true), false);
  assert.equal(economieActive("auto", { niveau: 0.15, enCharge: false }, false), true);
  assert.equal(economieActive("auto", { niveau: 0.15, enCharge: true }, false), false);
  assert.equal(economieActive("auto", { niveau: 0.8, enCharge: false }, false), false);
  assert.equal(economieActive("auto", null, true), true);
  assert.equal(intervalleCarte(true) > intervalleCarte(false), true);
});

test("intervalleCarte : s'espace quand on ne touche plus à rien", () => {
  assert.equal(intervalleCarte(false, 0), 5_000);
  assert.equal(intervalleCarte(false, 2 * 60_000), 10_000);
  assert.equal(intervalleCarte(false, 10 * 60_000), 20_000);
  assert.equal(intervalleCarte(true, 10 * 60_000), 60_000);
});

test("bateaux : rechargés toutes les 15 s (45 s en économie), tout de suite si la zone change ou si on suit un bateau", () => {
  const d = { cle: "zone-a", date: 0 };
  assert.equal(rechargerBateaux(null, "zone-a", 0, false, false), true);
  assert.equal(rechargerBateaux(d, "zone-a", 5_000, false, false), false);
  assert.equal(rechargerBateaux(d, "zone-a", 15_000, false, false), true);
  assert.equal(rechargerBateaux(d, "zone-a", 30_000, true, false), false);
  assert.equal(rechargerBateaux(d, "zone-a", 45_000, true, false), true);
  assert.equal(rechargerBateaux(d, "zone-b", 1_000, false, false), true);
  assert.equal(rechargerBateaux(d, "zone-a", 1_000, false, true), true);
});
