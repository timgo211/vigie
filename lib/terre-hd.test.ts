import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { aRecharger, morceauPour, sousLaCamera } from "./terre-hd.ts";
import { pointTerre } from "./espace.ts";

test("morceauPour : rien de loin, plus fin de près, 48 tuiles au plus", () => {
  assert.equal(morceauPour(45, 5, 5), null);
  const loin = morceauPour(45, 5, 2.8)!, pres = morceauPour(45, 5, 1.1)!;
  assert.ok(pres.zoom > loin.zoom);
  assert.ok(pres.latMax - pres.latMin < loin.latMax - loin.latMin);
  assert.ok(pres.zoom <= 8 && loin.zoom >= 4);
});

test("aRecharger : seulement si on a bougé ou changé de niveau", () => {
  const a = morceauPour(45, 5, 1.5)!;
  assert.equal(aRecharger(null, a), true);
  assert.equal(aRecharger(a, morceauPour(45.1, 5.1, 1.5)), false);
  assert.equal(aRecharger(a, morceauPour(50, 15, 1.5)), true);
  assert.equal(aRecharger(a, null), false);
});

test("sousLaCamera : retrouve le point de la Terre (même repère que pointTerre et la texture)", () => {
  const terre = new THREE.Object3D();
  terre.updateMatrixWorld();
  for (const [lat, lon] of [[48.85, 2.35], [-33.9, 151.2], [40.7, -74]]) {
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(...pointTerre(lat, lon, 2));
    const r = sousLaCamera(terre, camera);
    assert.ok(Math.abs(r.lat - lat) < 0.01, `lat ${r.lat} ≠ ${lat}`);
    assert.ok(Math.abs(r.lon - lon) < 0.01, `lon ${r.lon} ≠ ${lon}`);
  }
});
