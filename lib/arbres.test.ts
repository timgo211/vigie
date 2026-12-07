import { test } from "node:test";
import assert from "node:assert/strict";
import { arbresVersGeoJSON, dansPolygone, DETAIL_ARBRES, garderTuilesProches, hasard, MARGE_VOIE_M, planterArbres, tuileProche, type Vegetation } from "./arbres.ts";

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

test("planterArbres : aucun arbre sur la voie ferrée qui traverse le bois", () => {
  // Une voie nord-sud à 300 m à l'est du centre, à travers le bois.
  const lonVoie = c.longitude + 300 / (111_320 * Math.cos((c.latitude * Math.PI) / 180));
  const voie: [number, number][] = [[lonVoie, c.latitude - 0.02], [lonVoie, c.latitude + 0.02]];
  const sans = planterArbres([bois], c, DETAIL_ARBRES.detaille);
  const avec = planterArbres([bois], c, DETAIL_ARBRES.detaille, [voie]);
  const mLon = 111_320 * Math.cos((c.latitude * Math.PI) / 180);
  const surLaVoie = (a: { longitude: number }) => Math.abs((a.longitude - lonVoie) * mLon) < MARGE_VOIE_M;
  assert.ok(sans.some(surLaVoie), "sans voie, il y en avait sur les rails");
  assert.equal(avec.filter(surLaVoie).length, 0);
  assert.ok(avec.length > DETAIL_ARBRES.detaille.max * 0.8, `${avec.length} arbres malgré la voie`);
});

test("planterArbres : s'arrête quand le temps est écoulé, et reste rapide sur une grande forêt", () => {
  // Horloge factice : chaque lecture avance de 1 ms.
  let t = 0;
  const horloge = () => t++;
  const vite = planterArbres([bois], c, DETAIL_ARBRES.detaille, [], 2, horloge);
  const tout = planterArbres([bois], c, DETAIL_ARBRES.detaille);
  assert.ok(vite.length < tout.length, `${vite.length} < ${tout.length}`);
  // Une forêt au contour très détaillé (4 000 sommets), répétée 3 fois (comme dans plusieurs tuiles).
  const contour: [number, number][] = [];
  for (let k = 0; k <= 4000; k++) {
    const a = (k / 4000) * 2 * Math.PI, r = 0.03 * (1 + 0.05 * Math.sin(a * 40));
    contour.push([c.longitude + r * Math.cos(a), c.latitude + r * Math.sin(a) * 0.7]);
  }
  const foret: Vegetation = { classe: "forest", anneaux: [contour] };
  const debut = performance.now();
  const arbres = planterArbres([foret, foret, foret], c, DETAIL_ARBRES.detaille);
  const duree = performance.now() - debut;
  assert.equal(arbres.length, DETAIL_ARBRES.detaille.max);
  assert.ok(duree < 250, `${Math.round(duree)} ms`);
});

test("garderTuilesProches : seulement les tuiles les plus détaillées autour du centre", () => {
  const n = 2 ** 14;
  const x = Math.floor(((c.longitude + 180) / 360) * n);
  const y = Math.floor(((1 - Math.log(Math.tan(Math.PI / 4 + (c.latitude * Math.PI) / 360)) / Math.PI) / 2) * n);
  const ici = { tile: { z: 14, x, y }, nom: "ici" };
  const loin = { tile: { z: 14, x: x + 40, y }, nom: "loin" };
  const grossiere = { tile: { z: 10, x: x >> 4, y: y >> 4 }, nom: "grossière" };
  const sansTuile: { tile?: { z: number; x: number; y: number }; nom: string } = { nom: "geojson" };
  assert.equal(tuileProche(ici.tile, c, 500), true);
  assert.equal(tuileProche(loin.tile, c, 500), false);
  assert.deepEqual(garderTuilesProches([ici, loin, grossiere, sansTuile], c, 500).map((e) => e.nom), ["ici", "geojson"]);
  assert.deepEqual(garderTuilesProches([grossiere, loin], c, 500).map((e) => e.nom), ["grossière"]);
});
