import { test } from "node:test";
import assert from "node:assert/strict";
import { accrocherALaVoie, altitudeCabine, ecartCap, VOIE } from "./voie.ts";

const M = 111_320;
const lat = 49;
const mLon = M * Math.cos((lat * Math.PI) / 180);
// Une voie est-ouest qui passe à 30 m au nord du point (2, 49).
const voie: [number, number][] = [[1.99, lat + 30 / M], [2.01, lat + 30 / M]];

test("accrocherALaVoie : point de la voie le plus proche, dans le sens du train", () => {
  const vers_est = accrocherALaVoie({ longitude: 2, latitude: lat }, 80, [voie]);
  assert.ok(vers_est);
  assert.ok(Math.abs((vers_est.latitude - lat) * M - 30) < 0.01, "30 m au nord");
  assert.ok(Math.abs(vers_est.longitude - 2) * mLon < 0.01, "juste au-dessus");
  assert.ok(Math.abs(vers_est.cap - 90) < 0.01, `cap ${vers_est.cap}`);
  const vers_ouest = accrocherALaVoie({ longitude: 2, latitude: lat }, 250, [voie]);
  assert.ok(Math.abs(vers_ouest!.cap - 270) < 0.01, "même voie, dans l'autre sens");
  // Cap inconnu : le sens du tracé.
  assert.ok(Math.abs(accrocherALaVoie({ longitude: 2, latitude: lat }, null, [voie])!.cap - 90) < 0.01);
});

test("accrocherALaVoie : la plus proche de plusieurs voies, et rien au-delà du rayon", () => {
  const proche: [number, number][] = [[2, lat - 10 / M], [2, lat - 1000 / M]]; // nord-sud, 10 m au sud
  const r = accrocherALaVoie({ longitude: 2, latitude: lat }, 170, [voie, proche]);
  assert.ok(Math.abs((r!.latitude - lat) * M + 10) < 0.01, "10 m au sud");
  assert.ok(Math.abs(r!.cap - 180) < 0.01, `cap ${r!.cap}`);
  assert.equal(accrocherALaVoie({ longitude: 2, latitude: lat + 200 / M }, 90, [voie]), null, "voie à 170 m");
  assert.equal(accrocherALaVoie({ longitude: 2, latitude: lat }, 90, []), null);
  assert.equal(accrocherALaVoie({ longitude: 2, latitude: lat }, 90, [[[2, lat + 30 / M], [2, lat + 30 / M]]]), null, "segment vide");
});

test("altitudeCabine : le plus haut devant, plus les yeux ; dernière valeur si le relief manque", () => {
  assert.equal(altitudeCabine([120, 124, 118], null), 124 + VOIE.hauteurYeuxM);
  assert.equal(altitudeCabine([null, 130, null], 50), 130 + VOIE.hauteurYeuxM);
  assert.equal(altitudeCabine([null, null], 210), 210);
  assert.equal(altitudeCabine([], null), null);
  assert.equal(altitudeCabine([Number.NaN], 12), 12);
  assert.equal(ecartCap(350, 10), 20);
  assert.equal(ecartCap(90, 270), 180);
});

test("accrocherALaVoie : une voie qui croise celle du train est ignorée, même plus proche", () => {
  // Voie nord-sud à 5 m à l'est (elle croise), voie est-ouest à 30 m au nord (celle du train).
  const croise: [number, number][] = [[2 + 5 / mLon, lat - 0.01], [2 + 5 / mLon, lat + 0.01]];
  const r = accrocherALaVoie({ longitude: 2, latitude: lat }, 92, [croise, voie]);
  assert.ok(Math.abs((r!.latitude - lat) * M - 30) < 0.01, "la voie est-ouest, à 30 m");
  // Cap inconnu : on ne peut pas trier, la plus proche gagne.
  const s = accrocherALaVoie({ longitude: 2, latitude: lat }, null, [croise, voie]);
  assert.ok(Math.abs((s!.longitude - 2) * mLon - 5) < 0.01, "la voie nord-sud, à 5 m");
});

test("accrocherALaVoie : voie loin de la position estimée (jusqu'à 150 m)", () => {
  // Voie est-ouest à 120 m au nord.
  const loin: [number, number][] = [[1.99, lat + 120 / M], [2.01, lat + 120 / M]];
  const r = accrocherALaVoie({ longitude: 2, latitude: lat }, 95, [loin]);
  assert.ok(r && Math.abs((r.latitude - lat) * M - 120) < 0.01, "120 m au nord");
});

test("accrocherALaVoie : une voie parallèle un peu plus loin plutôt qu'une voie en biais", () => {
  // Voie en biais (30° avec le cap) à 20 m au sud, voie parallèle à 50 m au nord.
  const a = (30 * Math.PI) / 180;
  const enBiais: [number, number][] = [[2 - (500 * Math.cos(a)) / mLon, lat - 20 / M - (500 * Math.sin(a)) / M], [2 + (500 * Math.cos(a)) / mLon, lat - 20 / M + (500 * Math.sin(a)) / M]];
  const parallele: [number, number][] = [[1.99, lat + 50 / M], [2.01, lat + 50 / M]];
  const r = accrocherALaVoie({ longitude: 2, latitude: lat }, 90, [enBiais, parallele]);
  assert.ok(r && Math.abs((r.latitude - lat) * M - 50) < 0.01, `la parallèle (${(r!.latitude - lat) * M} m)`);
});

test("accrocherALaVoie : reste sur la voie suivie au tour d'avant", () => {
  // Deux voies parallèles à 46 et 50 m au nord ; au tour d'avant, le train était sur celle à 50 m.
  const v46: [number, number][] = [[1.99, lat + 46 / M], [2.01, lat + 46 / M]];
  const v50: [number, number][] = [[1.99, lat + 50 / M], [2.01, lat + 50 / M]];
  const precedent = { longitude: 2 - 300 / mLon, latitude: lat + 50 / M, cap: 90 };
  const r = accrocherALaVoie({ longitude: 2, latitude: lat }, 90, [v46, v50], VOIE.rayonAccrocheM, precedent);
  assert.ok(r && Math.abs((r.latitude - lat) * M - 50) < 0.01, "toujours celle à 50 m");
  const sans = accrocherALaVoie({ longitude: 2, latitude: lat }, 90, [v46, v50]);
  assert.ok(sans && Math.abs((sans.latitude - lat) * M - 46) < 0.01, "sans tour d'avant : la plus proche");
});
