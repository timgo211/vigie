import { test } from "node:test";
import assert from "node:assert/strict";
import { adresseWebcams, convertirWebcams } from "./webcams.ts";

test("webcams Windy : adresse et lecture", () => {
  assert.match(adresseWebcams(49.0097, 2.5479, 400), /nearby=49\.010,2\.548,250&limit=6/);
  const w = convertirWebcams({
    webcams: [
      { webcamId: 123, title: "Roissy - Pistes", status: "active", images: { current: { preview: "https://imgproxy.windy.com/x.jpg" } }, location: { city: "unknown", latitude: 49, longitude: 2.5 } },
      { webcamId: 456, title: "Sans image", status: "active", location: { latitude: 49, longitude: 2.5 } },
      { webcamId: 789, title: "Éteinte", status: "inactive", images: { current: { preview: "x" } }, location: { latitude: 49, longitude: 2.5 } },
    ],
  });
  assert.equal(w.length, 1);
  assert.equal(w[0].ville, null);
  assert.equal(w[0].page, "https://www.windy.com/webcams/123");
  assert.deepEqual(convertirWebcams(null), []);
});
