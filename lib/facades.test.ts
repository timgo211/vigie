import { test } from "node:test";
import assert from "node:assert/strict";
import { facades, EXPRESSION_FACADE } from "./facades.ts";

test("facades : 5 images carrées RGBA opaques, assombries en mode sombre", () => {
  const clair = facades(false), sombre = facades(true);
  assert.equal(clair.length, 5);
  for (const f of clair) {
    assert.equal(f.donnees.length, f.largeur * f.hauteur * 4);
    assert.equal(f.donnees[3], 255);
  }
  const somme = (d: Uint8ClampedArray) => d.reduce((s, v, i) => (i % 4 === 3 ? s : s + v), 0);
  assert.ok(somme(sombre[0].donnees) < somme(clair[0].donnees));
  // Chaque nom de façade utilisé dans l'expression existe.
  const noms = new Set(clair.map((f) => f.nom));
  for (const v of EXPRESSION_FACADE.flat(3)) if (typeof v === "string" && v.startsWith("facade-")) assert.ok(noms.has(v), v);
});
