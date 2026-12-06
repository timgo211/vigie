import { test } from "node:test";
import assert from "node:assert/strict";
import { adresseVent, convertirVent, grille, tuilesRadar } from "./meteo.ts";
import { lesPlusFrequents, noterPassages, statsVides } from "./stats.ts";
import type { Avion } from "./avions.ts";

test("radar : adresse des tuiles de la dernière image", () => {
  const url = tuilesRadar({ host: "https://tilecache.rainviewer.com", radar: { past: [{ path: "/v2/radar/1" }, { path: "/v2/radar/2" }] } });
  assert.equal(url, "https://tilecache.rainviewer.com/v2/radar/2/256/{z}/{x}/{y}/2/1_1.png");
  assert.equal(tuilesRadar({}), null);
});

test("vent : grille, adresse et lecture", () => {
  const g = grille({ latMin: 48, latMax: 49, lonMin: 2, lonMax: 3 }, 2);
  assert.equal(g.length, 4);
  assert.deepEqual(g[0], { latitude: 48.25, longitude: 2.25 });
  assert.match(adresseVent(g), /latitude=48.25,48.25,48.75,48.75/);
  const v = convertirVent([{ latitude: 48.25, longitude: 2.25, current: { wind_speed_10m: 18.4, wind_direction_10m: 250, wind_gusts_10m: 35 } }, { latitude: 1 }]);
  assert.deepEqual(v, [{ latitude: 48.25, longitude: 2.25, vitesse: 18, rafales: 35, direction: 250 }]);
});

test("statistiques : passages, compagnies et records", () => {
  const ici = { latitude: 48.85, longitude: 2.35 };
  const avion = (hex: string, indicatif: string, altitude: number, lat = 48.86) =>
    ({ hex, indicatif, immatriculation: null, type: "A320", latitude: lat, longitude: 2.35, altitude, vitesse: 300 }) as Avion;
  let s = statsVides(0);
  s = noterPassages(s, ici, [avion("a", "AFR12", 30000), avion("b", "AFR34", 5000), avion("c", "EZY1", 2000, 50)], [], [], 1000);
  assert.equal(s.avions, 2);
  assert.deepEqual(lesPlusFrequents(s.compagnies), [["AFR", 2]]);
  assert.equal(s.records.plusHaut?.nom, "AFR12");
  // Le même avion quelques secondes plus tard ne compte pas deux fois.
  s = noterPassages(s, ici, [avion("a", "AFR12", 31000)], [], [], 5000);
  assert.equal(s.avions, 2);
  assert.equal(s.records.plusHaut?.valeur, 31000);
  // Rien dans le rayon : mêmes stats.
  assert.equal(noterPassages(s, ici, [], [], [], 6000), s);
});

test("résumé du widget", async () => {
  const { resumeAutour } = await import("./resume.ts");
  const avion = { hex: "a", indicatif: "AFR12", latitude: 48.86, longitude: 2.35, altitude: 10000 } as Avion;
  const r = resumeAutour({ latitude: 48.85, longitude: 2.35, rayonKm: 25 }, [avion, { ...avion, hex: "s", altitude: "sol" } as Avion], [], []);
  assert.equal(r.avions, 1);
  assert.match(r.detail, /AFR12/);
  // Pour la montre : la liste des plus proches.
  assert.equal(r.proches.length, 1);
  assert.deepEqual({ ...r.proches[0], distanceKm: Math.round(r.proches[0].distanceKm) }, { nom: "AFR12", distanceKm: 1, altitudeM: 3048, type: undefined });
});
