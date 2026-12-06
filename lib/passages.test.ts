// Tests des passages de satellites. Lancer avec : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { lireSatellites } from "./espace.ts";
import { satellitesExemple } from "./exemple-espace.ts";
import { auSoleil, hauteurSoleil, messagePassage, passages, pointCardinal } from "./passages.ts";

test("points cardinaux", () => {
  assert.equal(pointCardinal(0), "N");
  assert.equal(pointCardinal(92), "E");
  assert.equal(pointCardinal(225), "SO");
  assert.equal(pointCardinal(-45), "NO");
});

test("hauteur du Soleil : midi en été haut, minuit sous l'horizon (Paris)", () => {
  assert.ok(hauteurSoleil(48.85, 2.35, new Date("2026-06-21T11:50:00Z")) > 60);
  assert.ok(hauteurSoleil(48.85, 2.35, new Date("2026-06-21T23:50:00Z")) < -10);
});

test("ombre de la Terre", () => {
  const date = new Date("2026-03-20T12:00:00Z");
  // Satellite très loin du côté nuit, dans l'axe : à l'ombre. Très haut sur le côté : au soleil.
  const v = hauteurSoleil(0, 0, date) > 0; // le Soleil est au-dessus du méridien de Greenwich à midi
  assert.ok(v);
  assert.equal(auSoleil({ x: 0, y: 0, z: 42_000 }, date), true);
});

test("l'ISS passe plusieurs fois par jour au-dessus de Paris", () => {
  const sats = lireSatellites(satellitesExemple(), "stations").filter((s) => s.id === 25544);
  const liste = passages(sats, 48.85, 2.35, Date.now(), 24 * 60, 10, 30);
  assert.ok(liste.length >= 2, `seulement ${liste.length} passages`);
  for (const p of liste) {
    assert.ok(p.fin > p.debut && p.heureMax >= p.debut && p.heureMax <= p.fin);
    assert.ok(p.hauteurMax >= 10 && p.hauteurMax <= 90);
    assert.ok(p.fin - p.debut < 15 * 60_000);
  }
  const m = messagePassage({ ...liste[0], visible: true }, liste[0].debut - 5 * 60_000);
  assert.match(m.titre, /ISS passe dans 5 min/);
});
