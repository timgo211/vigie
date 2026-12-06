import { test } from "node:test";
import assert from "node:assert/strict";
import { adresseLiveAtc } from "./liveatc.ts";

test("adresseLiveAtc : lien de recherche LiveATC avec le code OACI", () => {
  assert.equal(adresseLiveAtc("lfpg"), "https://www.liveatc.net/search/?icao=LFPG");
  assert.equal(adresseLiveAtc(" KJFK "), "https://www.liveatc.net/search/?icao=KJFK");
  assert.equal(adresseLiveAtc("a&b"), "https://www.liveatc.net/search/?icao=A%26B");
});
