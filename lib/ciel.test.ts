import { test } from "node:test";
import assert from "node:assert/strict";
import { avionsDansLeChamp, directionTelephone, ecartAzimut, positionDansLeCiel } from "./ciel.ts";
import type { Avion } from "./avions.ts";

const proche = (a: number, b: number) => Math.abs(a - b) < 1;

test("direction du téléphone tenu droit, puis incliné vers le ciel", () => {
  const droit = directionTelephone(0, 90, 0);
  assert.ok(proche(droit.azimut, 0) && proche(droit.elevation, 0));
  // Tourné de 90° (alpha compte dans le sens inverse des aiguilles) : il regarde vers l'ouest.
  assert.ok(proche(directionTelephone(90, 90, 0).azimut, 270));
  // Penché en arrière (bêta 135°) : il regarde à 45° au-dessus de l'horizon.
  assert.ok(proche(directionTelephone(0, 135, 0).elevation, 45));
  // À plat, écran vers le ciel : l'appareil photo regarde le sol.
  assert.ok(proche(directionTelephone(0, 0, 0).elevation, -90));
});

test("un avion à 10 km de haut et 10 km au nord est à 45° vers le nord", () => {
  const moi = { latitude: 48, longitude: 2 };
  const avion = { hex: "a", latitude: 48 + 10 / 111.2, longitude: 2, altitude: 32808 } as Avion;
  const p = positionDansLeCiel(moi, avion);
  assert.ok(p && proche(p.azimut, 0) && proche(p.elevation, 45));
  assert.equal(ecartAzimut(10, 350), 20);
  const vus = avionsDansLeChamp(moi, [avion, { ...avion, hex: "sol", altitude: "sol" } as Avion], { azimut: 5, elevation: 40 });
  assert.deepEqual(vus.map((v) => v.avion.hex), ["a"]);
  assert.equal(avionsDansLeChamp(moi, [avion], { azimut: 180, elevation: 40 }).length, 0);
});
