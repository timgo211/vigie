import { test } from "node:test";
import assert from "node:assert/strict";
import { arbresVersGeoJSON, dansPolygone, DETAIL_ARBRES, hasard, planterArbres, type Vegetation } from "./arbres.ts";

// Un bois carré d'environ 1,5 km autour du centre, avec une clairière au milieu.
const c = { latitude: 46.6, longitude: 6.0 };
const carre = (d: number): [number, number][] => [[c.longitude - d, c.latitude - d], [c.longitude + d, c.latitude - d], [c.longitude + d, c.latitude + d], [c.longitude - d, c.latitude + d], [c.longitude - d, c.latitude - d]];
const bois: Vegetation = { classe: "wood", anneaux: [carre(0.01), carre(0.002)] };

test("dansPolygone respecte les trous", () => {
  assert.equal(dansPolygone(c.longitude + 0.005, c.latitude, bois.anneaux), true);
  assert.equal(dansPolygone(c.longitude, c.latitude, bois.anneaux), false, "clairière");
  assert.equal(dansPolygone(c.longitude + 0.02, c.latitude, bois.anneaux), false);
});

test("planterArbres : dense en forêt, limité, stable, rien dans la clairière", () => {
  const detaille = planterArbres([bois], c, DETAIL_ARBRES.detaille);
  const econome = planterArbres([bois], c, DETAIL_ARBRES.econome);
  assert.ok(detaille.length > econome.length, `${detaille.length} > ${econome.length}`);
  assert.ok(detaille.length <= DETAIL_ARBRES.detaille.max);
  assert.ok(econome.length <= DETAIL_ARBRES.econome.max);
  assert.ok(detaille.every((a) => !dansPolygone(a.longitude, a.latitude, [carre(0.002)])));
  // Même endroit = mêmes arbres, même si le centre bouge un peu.
  const decale = planterArbres([bois], { latitude: c.latitude + 0.0005, longitude: c.longitude }, DETAIL_ARBRES.detaille);
  const cles = new Set(detaille.map((a) => `${a.longitude.toFixed(7)},${a.latitude.toFixed(7)}`));
  assert.ok(decale.filter((a) => cles.has(`${a.longitude.toFixed(7)},${a.latitude.toFixed(7)}`)).length > decale.length * 0.7);
  // Un pré : beaucoup moins d'arbres qu'une forêt de même taille.
  const pre = planterArbres([{ classe: "grass", anneaux: [carre(0.01)] }], c, DETAIL_ARBRES.detaille);
  assert.ok(pre.length < detaille.length / 3, `pré ${pre.length}`);
  assert.equal(planterArbres([{ classe: "sand", anneaux: [carre(0.01)] }], c, DETAIL_ARBRES.detaille).length, 0);
});

test("arbresVersGeoJSON : un tronc et 3 étages par arbre", () => {
  const g = arbresVersGeoJSON([{ longitude: 6, latitude: 46, hauteur: 20, rayon: 3, conifere: true, teinte: 0 }], 6);
  assert.equal(g.features.length, 4);
  const p = g.features.map((f) => f.properties as { bas: number; haut: number });
  assert.deepEqual(p.map((x) => x.haut), [6, 10, 15.6, 20]);
  assert.ok(hasard(1, 2) >= 0 && hasard(1, 2) < 1);
  assert.equal(hasard(1, 2), hasard(1, 2));
});
