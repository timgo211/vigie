import { test } from "node:test";
import assert from "node:assert/strict";
import { DERNIERS_MAX, listeBateauxRemarquables, listeRares, listeTrainsRares, nettoyerStats, noterPassages, statsVides, trainRare, type Stats } from "./stats.ts";
import { nomPavillon, pavillonDuMmsi } from "./pavillons.ts";
import type { Bateau } from "./bateaux.ts";
import type { Train } from "./trains-monde.ts";
import type { Avion } from "./avions.ts";

const ici = { latitude: 48.85, longitude: 2.35 };
const avion = (hex: string, plus: Partial<Avion> = {}): Avion => ({
  hex, indicatif: "AFR123", immatriculation: "F-GKXA", type: "A320", latitude: 48.86, longitude: 2.36,
  altitude: 12000, vitesse: 400, cap: 90, vitesseVerticale: 0, squawk: null, ...plus,
});

test("noterPassages : un A380 et un avion militaire vont dans les appareils rares", () => {
  let s = statsVides(1_000);
  s = noterPassages(s, ici, [
    avion("39c4a1", { type: "A388", indicatif: "AFR22", immatriculation: "F-HPJA" }),
    avion("3b7a1c", { type: "A320" }),
    avion("3ff001", { type: "C130", indicatif: "CTM1234", immatriculation: null }),
    avion("4ca001", { type: "A343", indicatif: "DLH400" }),
    avion("4ca002", { type: "GLF6", indicatif: "", plus: { interessant: true } }),
  ], [], [], 2_000);
  const rares = listeRares(s);
  assert.deepEqual(rares.map((r) => r.hex).sort(), ["39c4a1", "3ff001", "4ca001", "4ca002"]);
  assert.equal(s.rares!["4ca001"].raison, "Airbus A340");
  const a380 = s.rares!["39c4a1"];
  assert.equal(a380.raison, "Airbus A380");
  assert.equal(a380.immat, "F-HPJA");
  assert.equal(a380.compagnie, "AFR");
  assert.equal(a380.passages, 1);
  assert.equal(s.rares!["3ff001"].raison, "Transport militaire français");
  // Revu 7 h plus tard : 2e passage, la première date reste.
  s = noterPassages(s, ici, [avion("39c4a1", { type: "A388", indicatif: "AFR22", immatriculation: "F-HPJA" })], [], [], 2_000 + 7 * 3_600_000);
  assert.equal(s.rares!["39c4a1"].passages, 2);
  assert.equal(s.rares!["39c4a1"].premier, 2_000);
  assert.equal(listeRares(s)[0].hex, "39c4a1", "le plus récent en tête");
  // Trop loin (plus de 25 km) : pas compté.
  const loin = noterPassages(statsVides(), ici, [avion("39c4a2", { type: "A388", latitude: 50 })], [], []);
  assert.equal(listeRares(loin).length, 0);
});

test("noterPassages : derniers passages (10 au plus, sans doublon) et code hex des records", () => {
  let s = statsVides(0);
  for (let i = 0; i < 14; i++) s = noterPassages(s, ici, [avion(`a0000${i.toString(16)}`, { altitude: 10000 + i * 100 })], [], [], 1_000 + i);
  assert.equal(s.derniers!.length, DERNIERS_MAX);
  assert.equal(s.derniers![0].hex, "a0000d", "le dernier vu en tête");
  assert.equal(s.records.plusHaut?.hex, "a0000d");
  assert.equal(s.derniers![0].type, "A320");
  s = noterPassages(s, ici, [avion("a00005")], [], [], 1_000 + 8 * 3_600_000);
  assert.equal(s.derniers![0].hex, "a00005");
  assert.equal(new Set(s.derniers!.map((x) => x.hex)).size, s.derniers!.length, "pas de doublon");
});

test("noterPassages : stats enregistrées avant l'ajout des appareils rares", () => {
  const anciennes = { depuis: 0, vus: {}, avions: 0, bateaux: 0, trains: 0, compagnies: {}, types: {}, records: {} } as Stats;
  const s = noterPassages(anciennes, ici, [avion("39c4a1", { type: "A388" })], [], [], 5);
  assert.equal(listeRares(s).length, 1);
  assert.equal(s.derniers!.length, 1);
  assert.equal(listeRares(anciennes).length, 0);
});

const bateau = (mmsi: number, plus: Partial<Bateau> = {}): Bateau => ({
  mmsi, nom: "NORMANDIE", latitude: 48.86, longitude: 2.36, vitesse: 12, cap: 0, destination: null, type: "Passagers", vuLe: 0, ...plus,
});
const train = (id: string, plus: Partial<Train> = {}): Train => ({
  id, nom: "TGV 6201", genre: "Grande vitesse", depuis: "Paris", vers: "Lyon", depart: 0, arrivee: 1, retardMin: 0, tempsReel: false,
  latitude: 48.86, longitude: 2.36, cap: null, vitesseKmh: 250, ...plus,
});

test("noterPassages : bateaux par type, remarquables, records (vitesse AIS fausse ignorée)", () => {
  let s = statsVides(0);
  s = noterPassages(s, ici, [], [
    bateau(227000001),
    bateau(227000002, { nom: "FREMM AQUITAINE", type: "Militaire", vitesse: 102.3, latitude: 48.851 }),
    bateau(227000003, { nom: null, type: "Cargo", vitesse: 18, latitude: 49.5 }),
  ], [], 1_000);
  assert.equal(s.bateaux, 2, "le cargo est trop loin");
  assert.deepEqual(s.bateauxTypes, { Passagers: 1, Militaire: 1 });
  assert.deepEqual(listeBateauxRemarquables(s).map((b) => b.mmsi), [227000002]);
  assert.equal(s.recordsBateaux!.plusRapide!.mmsi, 227000001, "102,3 nœuds = vitesse inconnue");
  assert.equal(s.recordsBateaux!.plusProche!.nom, "FREMM AQUITAINE");
  assert.equal(s.bateauxDerniers!.length, 2);
  s = noterPassages(s, ici, [], [bateau(227000002, { nom: "FREMM AQUITAINE", type: "Militaire" })], [], 1_000 + 7 * 3_600_000);
  assert.equal(s.bateauxRemarquables!["227000002"].passages, 2);
  assert.equal(s.bateauxDerniers![0].mmsi, 227000002);
});

test("noterPassages : trains et transports urbains comptés à part", () => {
  let s = statsVides(0);
  s = noterPassages(s, ici, [], [], [
    train("t1"),
    train("t2", { nom: "TER 860001", genre: "Régional", vitesseKmh: 90, retardMin: 12, tempsReel: true }),
    train("u1", { urbain: true, genre: "Tram", nom: "Tram T3a", gps: undefined }),
    train("u2", { urbain: true, genre: "Bus", nom: "Bus 38", gps: "RATP" }),
    train("u3", { urbain: true, genre: "Bus", nom: "Bus" }),
  ], 1_000);
  assert.equal(s.trains, 2);
  assert.equal(s.urbains, 3);
  assert.deepEqual(s.trainsGenres, { "Grande vitesse": 1, "Régional": 1 });
  assert.deepEqual(s.urbainsGenres, { Tram: 1, Bus: 2 });
  assert.deepEqual(s.urbainsLignes, { "Tram T3a": 1, "Bus 38": 1 }, "un bus sans numéro de ligne n'est pas une ligne");
  assert.deepEqual(s.urbainsReseaux, { RATP: 1 });
  assert.equal(s.recordsTrains!.plusRapide!.nom, "TGV 6201");
  assert.equal(s.recordsTrains!.plusEnRetard!.valeur, 12);
  assert.equal(s.recordsTrains!.plusEnRetard!.genre, "Régional");
  assert.equal(s.trainsDerniers!.length, 2);
  assert.equal(s.records.plusHaut, undefined, "pas de record d'avion");
});

test("noterPassages : stats enregistrées avant les onglets par véhicule", () => {
  const anciennes = { depuis: 0, vus: {}, avions: 3, bateaux: 2, trains: 1, compagnies: {}, types: {}, records: {} } as Stats;
  const s = noterPassages(anciennes, ici, [], [bateau(227000001)], [train("u1", { urbain: true, genre: "Métro", nom: "Métro 14" })], 5);
  assert.equal(s.bateaux, 3);
  assert.equal(s.urbains, 1);
  assert.equal(s.trains, 1);
  assert.equal(listeBateauxRemarquables(anciennes).length, 0);
});

test("pavillon d'après le MMSI", () => {
  assert.equal(pavillonDuMmsi(227000001), "FR");
  assert.equal(pavillonDuMmsi(353123456), "PA");
  assert.equal(pavillonDuMmsi(636012345), "LR");
  assert.equal(pavillonDuMmsi(970123456), null, "balise de détresse");
  assert.equal(pavillonDuMmsi(12345), null);
  assert.match(nomPavillon("FR"), /France/);
});

test("trainRare : trains de nuit, internationaux, téléphériques et bus de nuit", () => {
  assert.equal(trainRare({ nom: "EST 9015", genre: "Grande vitesse" })?.raison, "Eurostar");
  assert.equal(trainRare({ nom: "NJ 469", genre: "Train de nuit" })?.raison, "Train de nuit");
  assert.equal(trainRare({ nom: "ICE 9553", genre: "Grande vitesse" })?.raison, "ICE");
  assert.equal(trainRare({ nom: "TGV INOUI 6201", genre: "Grande vitesse" }), null);
  assert.equal(trainRare({ nom: "TER 860001", genre: "Régional" }), null);
  assert.equal(trainRare({ nom: "Téléphérique", genre: "Téléphérique", urbain: true })?.emoji, "🚡");
  assert.equal(trainRare({ nom: "N140", genre: "Bus", urbain: true })?.raison, "Bus de nuit");
  assert.equal(trainRare({ nom: "Bus 38", genre: "Bus", urbain: true }), null);
});

test("noterPassages : mêmes catégories que les avions (pavillons, services, rares, derniers bus)", () => {
  let s = statsVides(0);
  s = noterPassages(s, ici, [], [bateau(227000001), bateau(353000001)], [
    train("t1", { nom: "TGV INOUI 6201" }),
    train("t2", { nom: "EST 9015", genre: "Grande vitesse" }),
    train("u1", { urbain: true, genre: "Bus", nom: "N140", vitesseKmh: 20 }),
    train("u2", { urbain: true, genre: "Téléphérique", nom: "Téléphérique", vitesseKmh: 15, latitude: 48.8501 }),
  ], 1_000);
  assert.deepEqual(s.bateauxPavillons, { FR: 1, PA: 1 });
  assert.deepEqual(s.trainsServices, { inoui: 1, eurostar: 1 });
  assert.deepEqual(listeTrainsRares(s.trainsRares).map((t) => t.nom), ["EST 9015"]);
  assert.deepEqual(listeTrainsRares(s.urbainsRares).map((t) => t.raison).sort(), ["Bus de nuit", "Téléphérique"]);
  assert.equal(s.urbainsDerniers!.length, 2);
  assert.equal(s.recordsUrbains!.plusRapide!.nom, "N140");
  assert.equal(s.recordsUrbains!.plusProche!.nom, "Téléphérique");
  // Le même Eurostar le lendemain : 2e passage.
  s = noterPassages(s, ici, [], [], [train("t3", { nom: "EST 9015" })], 1_000 + 24 * 3_600_000);
  assert.equal(s.trainsRares!["EST 9015"].passages, 2);
});

test("vitesses impossibles : ni record, et les anciens records absurdes sont effacés", () => {
  let s = statsVides(0);
  s = noterPassages(s, ici, [], [], [
    train("u1", { urbain: true, genre: "Bus", nom: "16", vitesseKmh: 595 }),
    train("u2", { urbain: true, genre: "Bus", nom: "62", vitesseKmh: 45 }),
    train("t1", { nom: "TER 1", genre: "Régional", vitesseKmh: 500 }),
  ], 1_000);
  assert.equal(s.recordsUrbains!.plusRapide!.nom, "62");
  assert.equal(s.recordsTrains!.plusRapide, undefined);
  // Stats enregistrées avant la correction (cas réel : ligne 16 à 595 km/h).
  const anciennes: Stats = { ...statsVides(0), recordsUrbains: { plusRapide: { valeur: 595, nom: "16", date: 0, genre: "Bus" }, plusProche: { valeur: 0.9, nom: "71", date: 0 } } };
  const propres = nettoyerStats(anciennes);
  assert.equal(propres.recordsUrbains!.plusRapide, undefined);
  assert.equal(propres.recordsUrbains!.plusProche!.nom, "71");
  assert.equal(anciennes.recordsUrbains!.plusRapide!.valeur, 595); // pas modifiées sur place
  // Rien à corriger : mêmes stats.
  assert.equal(nettoyerStats(s), s);
  // Le prochain passage remplace le record effacé.
  const apres = noterPassages(anciennes, ici, [], [], [train("u3", { urbain: true, genre: "Tram", nom: "A", vitesseKmh: 30 })], 2_000);
  assert.equal(apres.recordsUrbains!.plusRapide!.nom, "A");
});
