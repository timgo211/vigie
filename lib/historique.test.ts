import { test } from "node:test";
import assert from "node:assert/strict";
import { fusionner } from "./historique.ts";

test("fusionner trie, enlève les doublons et limite la taille", () => {
  const a = [{ titre: "A", corps: "x", date: 1 }, { titre: "B", corps: "y", date: 3 }];
  const b = [{ titre: "B", corps: "y", date: 3 }, { titre: "C", corps: "z", date: 2 }];
  assert.deepEqual(fusionner(a, b).map((e) => e.titre), ["B", "C", "A"]);
  assert.equal(fusionner(a, b, 2).length, 2);
});
