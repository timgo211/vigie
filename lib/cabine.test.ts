import { test } from "node:test";
import assert from "node:assert/strict";
import { COULOIR, couloirARefaire, couloirDevant, filtreHorsCouloir, pointVers } from "./cabine.ts";

const distanceM = (a: [number, number], b: [number, number]) =>
  Math.hypot((a[0] - b[0]) * 111_320 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 111_320);

test("pointVers : 1 km vers l'est, puis vers le nord", () => {
  const est = pointVers(2.35, 48.85, 90, 1000);
  assert.ok(Math.abs(distanceM([2.35, 48.85], est) - 1000) < 1);
  assert.ok(est[0] > 2.35 && Math.abs(est[1] - 48.85) < 1e-9);
  const nord = pointVers(2.35, 48.85, 0, 1000);
  assert.ok(nord[1] > 48.85 && Math.abs(nord[0] - 2.35) < 1e-9);
});

test("couloirDevant : un peu derrière, loin devant, dans le sens du cap", () => {
  const c = couloirDevant(2.35, 48.85, 90);
  const [debut, fin] = c.ligne;
  assert.ok(debut[0] < 2.35 && fin[0] > 2.35, "derrière à l'ouest, devant à l'est");
  assert.ok(Math.abs(distanceM([2.35, 48.85], debut) - COULOIR.arriereM) < 1);
  assert.ok(Math.abs(distanceM([2.35, 48.85], fin) - COULOIR.avantM) < 1);
});

test("couloirARefaire : seulement après avoir avancé ou tourné nettement", () => {
  const c = couloirDevant(2.35, 48.85, 350);
  assert.equal(couloirARefaire(null, 2.35, 48.85, 350), true);
  assert.equal(couloirARefaire(c, 2.35, 48.85, 355), false, "presque pareil");
  assert.equal(couloirARefaire(c, 2.35, 48.85, 10), false, "20° en passant par le nord");
  assert.equal(couloirARefaire(c, 2.35, 48.85, 30), true, "40° de virage");
  const plusLoin = pointVers(2.35, 48.85, 350, COULOIR.refaireApresM + 50);
  assert.equal(couloirARefaire(c, plusLoin[0], plusLoin[1], 350), true);
  const unPeu = pointVers(2.35, 48.85, 350, 100);
  assert.equal(couloirARefaire(c, unPeu[0], unPeu[1], 350), false);
});

test("filtreHorsCouloir : expression « distance » sur la ligne du couloir", () => {
  const c = couloirDevant(2.35, 48.85, 0);
  const f = filtreHorsCouloir(c) as [string, [string, { type: string; coordinates: unknown }], number];
  assert.equal(f[0], ">");
  assert.equal(f[1][0], "distance");
  assert.equal(f[1][1].type, "LineString");
  assert.deepEqual(f[1][1].coordinates, c.ligne);
  assert.equal(f[2], COULOIR.margeM);
});
