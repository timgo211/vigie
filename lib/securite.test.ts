import { test } from "node:test";
import assert from "node:assert/strict";
import { autoriser, clesPushValides, endpointPushValide } from "./securite.ts";
import { boiteAutour, lireOpenSky } from "./sources-avions.ts";

test("autoriser : limite par fenêtre glissante", () => {
  const t = 1_000_000;
  for (let i = 0; i < 3; i++) assert.equal(autoriser("test-a", 3, 60_000, t + i), true);
  assert.equal(autoriser("test-a", 3, 60_000, t + 10), false);
  assert.equal(autoriser("test-a", 3, 60_000, t + 61_000), true);
});

test("endpointPushValide : seulement les vrais services de notification", () => {
  assert.equal(endpointPushValide("https://fcm.googleapis.com/fcm/send/abc"), true);
  assert.equal(endpointPushValide("https://updates.push.services.mozilla.com/wpush/v2/x"), true);
  assert.equal(endpointPushValide("https://web.push.apple.com/abc"), true);
  assert.equal(endpointPushValide("https://exemple.com/fcm.googleapis.com"), false);
  assert.equal(endpointPushValide("http://fcm.googleapis.com/x"), false);
  assert.equal(endpointPushValide("https://fcm.googleapis.com:8443/x"), false);
  assert.equal(endpointPushValide("https://169.254.169.254/"), false);
});

test("clesPushValides : longueurs des clés", () => {
  assert.equal(clesPushValides({ p256dh: "B".repeat(87), auth: "a".repeat(22) }), true);
  assert.equal(clesPushValides({ p256dh: "B".repeat(20), auth: "a".repeat(22) }), false);
  assert.equal(clesPushValides({ p256dh: "B".repeat(87), auth: "<script>" }), false);
});

test("lireOpenSky : conversion en pieds et nœuds", () => {
  const r = lireOpenSky({ states: [["3c6444", "DLH4AB  ", "Germany", 0, 0, 2.1, 48.7, 10000, false, 200, 90, 5, null, 10100, "1000"], ["bad"]] });
  assert.equal(r.ac?.length, 1);
  assert.equal(r.ac?.[0].alt_baro, 32808);
  assert.equal(r.ac?.[0].gs, 389);
  const b = boiteAutour(48, 2, 60);
  assert.equal(Number(b.lamax) - Number(b.lamin), 2);
});
