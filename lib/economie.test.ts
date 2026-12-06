import { test } from "node:test";
import assert from "node:assert/strict";
import { economieActive, intervalleCarte } from "./economie.ts";

test("economieActive : réglage, batterie faible hors charge, économie de données", () => {
  assert.equal(economieActive("oui", null, false), true);
  assert.equal(economieActive("non", { niveau: 0.05, enCharge: false }, true), false);
  assert.equal(economieActive("auto", { niveau: 0.15, enCharge: false }, false), true);
  assert.equal(economieActive("auto", { niveau: 0.15, enCharge: true }, false), false);
  assert.equal(economieActive("auto", { niveau: 0.8, enCharge: false }, false), false);
  assert.equal(economieActive("auto", null, true), true);
  assert.equal(intervalleCarte(true) > intervalleCarte(false), true);
});
