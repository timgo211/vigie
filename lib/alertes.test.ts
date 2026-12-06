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
