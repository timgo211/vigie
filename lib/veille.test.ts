import { test } from "node:test";
import assert from "node:assert/strict";
import { lireReglages, lireVus, OUBLI_MS, prochesDuLieu, tourDeVeille, type ReglagesVeille } from "./veille.ts";
import type { Avion } from "./avions.ts";
import type { Train } from "./trains-monde.ts";
import { idTrain } from "./alertes.ts";
import { SANS_FILTRE } from "./filtres.ts";

const reglages: ReglagesVeille = {
  latitude: 48.85, longitude: 2.35, rayonKm: 10, avions: true, bateaux: true, trains: true, favorisSeulement: false, favoris: [], calme: null, filtres: SANS_FILTRE, passages: false, choixPassages: { objets: [], tous: false }, zone: null, filtresAlertes: null, speciauxSeulement: false,
};
const avion = (hex: string, latitude: number): Avion => ({
  hex, indicatif: hex.toUpperCase(), immatriculation: null, type: null,
  latitude, longitude: 2.35, altitude: 3000, vitesse: 200, cap: 0,
} as Avion);

test("lireReglages refuse un rayon trop grand ou une position absurde", () => {
  assert.equal(lireReglages({ ...reglages, rayonKm: 500 }), null);
  assert.equal(lireReglages({ ...reglages, latitude: 120 }), null);
  assert.equal(lireReglages("n'importe quoi"), null);
  const ok = lireReglages({ ...reglages, favoris: ["a-39856a", "pas bon", 3] });
  assert.deepEqual(ok?.favoris, ["a-39856a"]);
});

test("prochesDuLieu garde seulement ce qui est dans le rayon", () => {
  const proches = prochesDuLieu(reglages, [avion("aaa", 48.86), avion("bbb", 49.5)], []);
  assert.deepEqual(proches.map((p) => p.id), ["a-aaa"]);
});

test("premier tour silencieux, puis alerte pour un nouvel arrivant", () => {
  const t0 = 1_000_000;
  const premier = tourDeVeille(reglages, prochesDuLieu(reglages, [avion("aaa", 48.86)], []), null, t0);
  assert.equal(premier.messages.length, 0);

  const second = tourDeVeille(
    reglages, prochesDuLieu(reglages, [avion("aaa", 48.86), avion("bbb", 48.87)], []), premier.vus, t0 + 60_000,
  );
  assert.equal(second.messages.length, 1);
  assert.match(second.messages[0].corps, /BBB/);
  assert.doesNotMatch(second.messages[0].corps, /AAA/);
});

test("un avion revenu après l'oubli déclenche une nouvelle alerte", () => {
  const vus = { "a-aaa": 0 };
  const tour = tourDeVeille(reglages, prochesDuLieu(reglages, [avion("aaa", 48.86)], []), vus, OUBLI_MS + 1);
  assert.equal(tour.messages.length, 1);
  const encore = tourDeVeille(reglages, prochesDuLieu(reglages, [avion("aaa", 48.86)], []), tour.vus, OUBLI_MS + 60_000);
  assert.equal(encore.messages.length, 0);
});

test("lireVus garde seulement les identifiants valides", () => {
  assert.equal(lireVus(null), null);
  assert.equal(lireVus([1, 2]), null);
  assert.deepEqual(lireVus({ "a-3c6444": 5, "x-pirate": 1, "b-227000000": "hier" }), { "a-3c6444": 5 });
});

test("les trains dans le rayon donnent aussi une alerte", () => {
  const train = { id: "fr:sncf:OCESN3105F:2026-12-06", nom: "TER 3105", latitude: 48.86, longitude: 2.35 } as Train;
  const loin = { ...train, id: "autre", latitude: 49.5 };
  const proches = prochesDuLieu(reglages, [], [], [train, loin]);
  assert.deepEqual(proches.map((p) => p.id), [idTrain(train.id)]);
  assert.match(proches[0].id, /^t-[0-9a-z]{1,7}$/);
  assert.equal(prochesDuLieu({ ...reglages, trains: false }, [], [], [train]).length, 0);
  // L'identifiant court passe la vérification des déjà-vus.
  assert.ok(proches[0].id in (lireVus({ [proches[0].id]: 1 }) ?? {}));
  const second = tourDeVeille(reglages, proches, {}, 1_000_000);
  assert.match(second.messages[0].corps, /TER 3105/);
});

test("heure calme : rien n'est envoyé, mais ce qui est là est noté", () => {
  const calme = { ...reglages, calme: { debut: 0, fin: 1439, fuseau: "UTC" } };
  const proches = prochesDuLieu(calme, [avion("aaa", 48.86)], []);
  const r = tourDeVeille(calme, proches, {}, Date.parse("2026-12-06T12:00:00Z"));
  assert.equal(r.messages.length, 0);
  assert.ok("a-aaa" in r.vus);
});

test("les filtres s'appliquent aussi à la veille", () => {
  const f = { ...reglages, filtres: { ...SANS_FILTRE, compagnie: "AFR" } };
  assert.deepEqual(prochesDuLieu(f, [avion("afr1", 48.86), avion("ezy2", 48.86)], []).map((p) => p.id), ["a-afr1"]);
});
