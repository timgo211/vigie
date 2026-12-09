// Tests des alertes "autour de moi". Lancer avec : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { messagesAlerte, nouveauxArrivants, type Proximite } from "./alertes.ts";

const p = (id: string, libelle: string, distance: number, genre: "avion" | "bateau" = "avion"): Proximite =>
  ({ id, genre, libelle, distance });

test("ne signale un élément qu'une seule fois", () => {
  const vus = new Set<string>();
  assert.deepEqual(nouveauxArrivants([p("a-1", "AFR1", 5)], vus).map((x) => x.id), ["a-1"]);
  assert.deepEqual(nouveauxArrivants([p("a-1", "AFR1", 3), p("b-2", "BELLE ILE", 8, "bateau")], vus).map((x) => x.id), ["b-2"]);
  assert.deepEqual(nouveauxArrivants([p("a-1", "AFR1", 1)], vus), []);
});

test("un message par favori, les autres regroupés", () => {
  const messages = messagesAlerte(
    [p("a-1", "AFR1", 12.4), p("b-2", "BELLE ILE", 0.6, "bateau"), p("a-3", "EZY3", 4), p("a-4", "RYR4", 20), p("a-5", "DLH5", 30)],
    new Set(["b-2"]),
    false,
  );
  assert.deepEqual(messages, [
    { titre: "⭐ BELLE ILE approche", corps: "Bateau favori à 600 m de toi.", favori: true },
    { titre: "4 nouveaux dans ton rayon", corps: "EZY3 (4 km), AFR1 (12 km), RYR4 (20 km) et 1 autre.", favori: false },
  ]);
});

test("mode favoris seulement", () => {
  assert.deepEqual(messagesAlerte([p("a-1", "AFR1", 5)], new Set(), true), []);
  assert.equal(messagesAlerte([p("a-1", "AFR1", 5)], new Set(["a-1"]), true).length, 1);
});

test("un seul nouveau : titre au singulier", () => {
  assert.deepEqual(messagesAlerte([p("a-1", "AFR1", 5)], new Set(), false), [
    { titre: "Nouveau dans ton rayon", corps: "AFR1 (5 km).", favori: false },
  ]);
});

import { volSpecial } from "./vols-speciaux.ts";

test("volSpecial : A380, Canadair, Patrouille, militaire, avion ordinaire", () => {
  assert.equal(volSpecial({ type: "A388", indicatif: "AFR22" })?.nom, "Airbus A380");
  assert.match(volSpecial({ type: "CL2T", indicatif: "" })!.nom, /Canadair/);
  assert.match(volSpecial({ type: "DH8D", indicatif: "MILAN73" })!.nom, /Sécurité civile/);
  assert.match(volSpecial({ type: "ALPJ", indicatif: "" })!.nom, /Patrouille/);
  assert.equal(volSpecial({ type: "C30J", indicatif: "", plus: { militaire: true } })?.nom, "Avion militaire");
  assert.equal(volSpecial({ type: "A320", indicatif: "EZY12" }), null);
});

test("messagesAlerte : un vol spécial a sa propre alerte, même en « spéciaux seulement »", () => {
  const liste = [
    { id: "a-1", genre: "avion" as const, libelle: "AFR22", distance: 8, special: "🐳 Airbus A380" },
    { id: "a-2", genre: "avion" as const, libelle: "EZY1", distance: 3 },
  ];
  const tous = messagesAlerte(liste, new Set(), false);
  assert.equal(tous.length, 2);
  assert.match(tous[0].titre, /A380/);
  const seuls = messagesAlerte(liste, new Set(), false, true);
  assert.equal(seuls.length, 1);
  assert.match(seuls[0].titre, /✨/);
});

test("appareilRemarquable : Beluga, A340, MD-11, ancien, marqué intéressant, ordinaire", async () => {
  const { appareilRemarquable } = await import("./vols-speciaux.ts");
  assert.equal(appareilRemarquable({ type: "A337", indicatif: "BGA114" })?.nom, "Airbus Beluga");
  assert.equal(appareilRemarquable({ type: "A346", indicatif: "DLH123" })?.nom, "Airbus A340");
  assert.equal(appareilRemarquable({ type: "MD11", indicatif: "" })?.nom, "McDonnell Douglas MD-11");
  assert.match(appareilRemarquable({ type: "DC6", indicatif: "" })!.nom, /historique/);
  assert.equal(appareilRemarquable({ type: "C30J", indicatif: "", plus: { militaire: true } })?.nom, "Avion militaire");
  assert.equal(appareilRemarquable({ type: "GLF6", indicatif: "", plus: { interessant: true } })?.nom, "Appareil remarquable");
  assert.equal(appareilRemarquable({ type: "A320", indicatif: "EZY12" }), null);
  // Pas d'alerte pour ces appareils remarquables : seuls les vols spéciaux en ont.
  assert.equal(volSpecial({ type: "A346", indicatif: "DLH123" }), null);
});
