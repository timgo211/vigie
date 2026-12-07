import { test } from "node:test";
import assert from "node:assert/strict";
import { DOUCEUR_RECUE, ecartSigne, facteur, imagesCockpit, predire, PROLONGER_MAX_MS, rapprocher, SAUT_M, type Camera } from "./pilote.ts";

const M = 111_320;
const lat = 49;
const mLon = M * Math.cos((lat * Math.PI) / 180);

test("predire : train à horaires, position le long du tracé à tout instant", () => {
  const trace: [number, number][] = [[2, lat], [2 + 1000 / mLon, lat]]; // 1 km vers l'est
  const retour: [number, number][] = [[2 + 1000 / mLon, lat], [2 + 2000 / mLon, lat]];
  const s = { longitude: 2, latitude: lat, cap: 90, vitesseMs: null, quand: 0, troncons: [{ trace, depart: 0, arrivee: 100_000 }, { trace: retour, depart: 160_000, arrivee: 260_000 }] };
  const p = predire(s, 25_000);
  assert.ok(Math.abs((p.longitude - 2) * mLon - 250) < 0.5, "250 m au quart du temps");
  assert.ok(Math.abs((p.cap ?? 0) - 90) < 0.01);
  // Le mouvement est continu : 1/60 s plus tard, à peine plus loin.
  const q = predire(s, 25_000 + 1000 / 60);
  assert.ok((q.longitude - p.longitude) * mLon > 0 && (q.longitude - p.longitude) * mLon < 0.5);
  // Arrêt en gare entre deux tronçons : au bout du premier.
  assert.ok(Math.abs((predire(s, 130_000).longitude - 2) * mLon - 1000) < 0.5, "en gare, à 1 km");
  assert.ok(Math.abs((predire(s, 210_000).longitude - 2) * mLon - 1500) < 0.5, "second tronçon, à mi-chemin");
  // Après le dernier tronçon : on prolonge (sans vitesse : on reste sur place).
  assert.equal(predire(s, 300_000).longitude, 2);
});

test("predire : avion ou bateau, mouvement prolongé (20 s au plus)", () => {
  const s = { longitude: 2, latitude: lat, cap: 0, vitesseMs: 100, quand: 1000 };
  assert.ok(Math.abs((predire(s, 6000).latitude - lat) * M - 500) < 0.01, "5 s à 100 m/s vers le nord");
  assert.ok(Math.abs((predire(s, 1000 + 60_000).latitude - lat) * M - (100 * PROLONGER_MAX_MS) / 1000) < 0.01, "pas plus de 20 s");
  assert.equal(predire({ ...s, cap: null }, 6000).latitude, lat, "cap inconnu : sur place");
  assert.equal(predire({ ...s, vitesseMs: null }, 6000).latitude, lat, "vitesse inconnue : sur place");
});

test("rapprocher : la caméra glisse vers la cible, sans à-coup", () => {
  const cam: Camera = { longitude: 2, latitude: lat, altitude: 100, cap: 350 };
  const cible: Camera = { longitude: 2 + 100 / mLon, latitude: lat, altitude: 110, cap: 10 };
  assert.deepEqual(rapprocher(null, cible, 0.016, DOUCEUR_RECUE), cible, "première image : directement");
  const a = rapprocher(cam, cible, 0.1, DOUCEUR_RECUE);
  const fait = (a.longitude - 2) * mLon;
  assert.ok(fait > 0 && fait < 100, `un bout du chemin (${fait} m)`);
  assert.ok(a.altitude > 100 && a.altitude < 110);
  // Le cap passe par le nord (350 → 10), pas par le sud.
  assert.ok(a.cap > 350 || a.cap < 10, `cap ${a.cap}`);
  // Cible très loin : saut direct.
  const loin = { ...cible, longitude: 2 + (SAUT_M + 500) / mLon };
  assert.deepEqual(rapprocher(cam, loin, 0.016, DOUCEUR_RECUE), loin);
  // Après longtemps, on est arrivé.
  let c = cam;
  for (let i = 0; i < 600; i++) c = rapprocher(c, cible, 1 / 60, DOUCEUR_RECUE);
  assert.ok(Math.abs((c.longitude - cible.longitude) * mLon) < 0.1);
});

test("rapprocher : la caméra monte tout de suite quand le sol monte (jamais sous le relief)", () => {
  const cam: Camera = { longitude: 2, latitude: lat, altitude: 3, cap: 0 };
  const cible: Camera = { longitude: 2, latitude: lat, altitude: 273, cap: 0 };
  assert.equal(rapprocher(cam, cible, 1 / 60, DOUCEUR_RECUE, 272.5).altitude, 272.5);
  // Le sol descend : la caméra descend en douceur.
  const haut: Camera = { ...cam, altitude: 300 };
  const a = rapprocher(haut, cible, 1 / 60, DOUCEUR_RECUE, 272.5).altitude;
  assert.ok(a < 300 && a > 290, `${a}`);
});

test("facteur, ecartSigne, images par seconde", () => {
  assert.equal(facteur(0, 1), 0);
  assert.equal(facteur(1, 0), 1);
  assert.ok(Math.abs(facteur(1, 1) - (1 - Math.exp(-1))) < 1e-12);
  assert.equal(ecartSigne(350, 10), 20);
  assert.equal(ecartSigne(10, 350), -20);
  assert.equal(imagesCockpit(false), 60);
  assert.equal(imagesCockpit(true), 30);
});
