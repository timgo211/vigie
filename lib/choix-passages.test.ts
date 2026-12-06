import { test } from "node:test";
import assert from "node:assert/strict";
import { lireChoixPassages, passageAPrevenir } from "./choix-passages.ts";
import type { Passage } from "./passages.ts";

const passage = (id: number, visible: boolean, hauteurMax: number): Passage => ({
  id, nom: "ISS (ZARYA)", debut: 0, heureMax: 0, fin: 0, hauteurMax, depuis: "O", vers: "E", visible,
});

test("lireChoixPassages : ancien réglage « passages » = les 3 objets, visibles seulement", () => {
  assert.deepEqual(lireChoixPassages(null, true).objets.sort(), [20580, 25544, 48274]);
  assert.equal(lireChoixPassages(null, true).tous, false);
  assert.deepEqual(lireChoixPassages(null, false).objets, []);
});

test("lireChoixPassages : ne garde que les objets connus, sans doublon", () => {
  assert.deepEqual(lireChoixPassages({ objets: [25544, 25544, 999, "x"], tous: true }), { objets: [25544], tous: true });
});

test("passageAPrevenir : objet choisi, visible ou haut si « tous »", () => {
  const iss = { objets: [25544], tous: false };
  assert.equal(passageAPrevenir(passage(25544, true, 15), iss), true);
  assert.equal(passageAPrevenir(passage(25544, false, 70), iss), false);
  assert.equal(passageAPrevenir(passage(25544, false, 70), { ...iss, tous: true }), true);
  assert.equal(passageAPrevenir(passage(25544, false, 15), { ...iss, tous: true }), false);
  assert.equal(passageAPrevenir(passage(20580, true, 50), iss), false); // Hubble pas choisi
});
