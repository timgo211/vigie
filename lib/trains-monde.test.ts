import { test } from "node:test";
import assert from "node:assert/strict";
import { convertirSegments, decoderTrace, pointSurTrace, trainsMaintenant } from "./trains-monde.ts";

test("decoderTrace lit l'exemple officiel Google", () => {
  // Exemple de la documentation : (38.5, -120.2), (40.7, -120.95), (43.252, -126.453)
  const points = decoderTrace("_p~iF~ps|U_ulLnnqC_mqNvxq`@");
  assert.deepEqual(points, [[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]]);
});

test("pointSurTrace avance le long du tracé", () => {
  const trace: [number, number][] = [[0, 0], [0, 1], [0, 2]];
  const milieu = pointSurTrace(trace, 0.5);
  assert.ok(Math.abs(milieu.latitude - 1) < 0.01);
  assert.ok(Math.abs(milieu.cap) < 1);
  assert.equal(pointSurTrace(trace, 2).latitude, 2);
});

test("convertirSegments garde les trains et calcule le retard", () => {
  const segments = convertirSegments([
    {
      trips: [{ tripId: "fr_1", displayName: "TGV 6201" }], mode: "HIGHSPEED_RAIL",
      from: { name: "Paris Gare de Lyon" }, to: { name: "Lyon Part-Dieu" },
      departure: "2026-12-06T12:05:00Z", arrival: "2026-12-06T14:05:00Z",
      scheduledDeparture: "2026-12-06T12:00:00Z", realTime: true, polyline: "_p~iF~ps|U_ulLnnqC",
    },
    { trips: [{ tripId: "bus" }], mode: "BUS", departure: "2026-12-06T12:00:00Z", arrival: "2026-12-06T13:00:00Z", polyline: "_p~iF~ps|U_ulLnnqC" },
  ]);
  assert.equal(segments.length, 1);
  assert.equal(segments[0].retardMin, 5);
  assert.equal(segments[0].genre, "Grande vitesse");
  const trains = trainsMaintenant(segments, Date.parse("2026-12-06T13:05:00Z"));
  assert.equal(trains.length, 1);
  assert.equal(trainsMaintenant(segments, Date.parse("2026-12-06T15:00:00Z")).length, 0);
});
