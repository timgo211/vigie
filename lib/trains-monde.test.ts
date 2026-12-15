import { test } from "node:test";
import assert from "node:assert/strict";
import { vitesseMoyenne, alleger, couperAuCreneau, convertirDetailsTrain, convertirSegments, estTrainLocal, couperTrace, decoderTrace, pointSurTrace, trainsMaintenant } from "./trains-monde.ts";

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

test("convertirSegments garde les trains (et marque les bus comme urbains), calcule le retard", () => {
  const segments = convertirSegments([
    {
      trips: [{ tripId: "fr_1", displayName: "TGV 6201" }], mode: "HIGHSPEED_RAIL",
      from: { name: "Paris Gare de Lyon" }, to: { name: "Lyon Part-Dieu" },
      departure: "2026-12-06T12:05:00Z", arrival: "2026-12-06T14:05:00Z",
      scheduledDeparture: "2026-12-06T12:00:00Z", realTime: true, polyline: "_p~iF~ps|U_ulLnnqC",
    },
    { trips: [{ tripId: "bus" }], mode: "BUS", routeColor: "FF7E2E", departure: "2026-12-06T12:00:00Z", arrival: "2026-12-06T13:00:00Z", polyline: "_p~iF~ps|U_ulLnnqC" },
  ]);
  assert.equal(segments.length, 2);
  assert.equal(segments[0].retardMin, 5);
  assert.equal(segments[0].genre, "Grande vitesse");
  assert.equal(segments[0].urbain, undefined);
  assert.equal(segments[1].genre, "Bus");
  assert.equal(segments[1].urbain, true);
  assert.equal(segments[1].couleur, "#ff7e2e");
  assert.equal(segments[0].couleur, undefined);
  const trains = trainsMaintenant(segments.filter((s) => !s.urbain), Date.parse("2026-12-06T13:05:00Z"));
  assert.equal(trains.length, 1);
  assert.equal(trainsMaintenant(segments, Date.parse("2026-12-06T15:00:00Z")).length, 0);
});

test("convertirDetailsTrain liste les arrêts avec retards et voies", () => {
  const d = convertirDetailsTrain({
    legs: [{
      agencyName: "SNCF Voyageurs", headsign: "Marseille", bikesAllowed: true,
      tripFrom: { name: "Paris" }, tripTo: { name: "Marseille" },
      from: { name: "Paris", departure: "2026-12-06T12:05:00Z", scheduledDeparture: "2026-12-06T12:00:00Z", track: "K" },
      intermediateStops: [{ name: "Lyon", arrival: "2026-12-06T14:10:00Z", scheduledArrival: "2026-12-06T14:00:00Z" }],
      to: { name: "Marseille", arrival: "2026-12-06T15:30:00Z", scheduledArrival: "2026-12-06T15:30:00Z" },
      alerts: [{ headerText: "Travaux" }, { headerText: "Travaux" }],
      legGeometry: { points: "_p~iF~ps|U_ulLnnqC", precision: 5, length: 2 },
    }],
  });
  assert.ok(d);
  assert.equal(d.arrets.length, 3);
  assert.equal(d.arrets[0].retardMin, 5);
  assert.equal(d.arrets[0].voie, "K");
  assert.equal(d.arrets[1].retardMin, 10);
  assert.equal(d.velos, true);
  assert.deepEqual(d.alertes, ["Travaux"]);
  assert.deepEqual(d.trace, [[-120.2, 38.5], [-120.95, 40.7]]);
  assert.equal(convertirDetailsTrain({}), null);
});

test("couperTrace sépare le fait et le reste à la position du train", () => {
  const trace: [number, number][] = [[0, 0], [0, 1], [0, 2], [0, 3]];
  const { fait, avenir } = couperTrace(trace, { longitude: 0.01, latitude: 1.1 });
  assert.deepEqual(fait, [[0, 0], [0, 1], [0.01, 1.1]]);
  assert.deepEqual(avenir, [[0.01, 1.1], [0, 2], [0, 3]]);
});

test("alleger réduit un tracé trop long en gardant les bouts", () => {
  const long = Array.from({ length: 5000 }, (_, i): [number, number] => [i, 0]);
  const court = alleger(long, 1000);
  assert.ok(court.length <= 1001);
  assert.deepEqual(court[0], [0, 0]);
  assert.deepEqual(court.at(-1), [4999, 0]);
});

test("vitesseMoyenne : longueur de la voie divisée par le temps", () => {
  // 1 degré de latitude ≈ 111 km, parcouru en 1 h.
  assert.ok(Math.abs((vitesseMoyenne([[0, 0], [0, 1]], 0, 3_600_000) ?? 0) - 111) <= 1);
  assert.equal(vitesseMoyenne([[0, 0], [0, 1]], 0, 0), null);
  assert.equal(vitesseMoyenne([[0, 0], [0, 10]], 0, 3_600_000), null); // 1 100 km/h : absurde
  // 111 km/h : crédible pour un TGV, pas pour un bus ni un tram.
  assert.equal(vitesseMoyenne([[0, 0], [0, 1]], 0, 3_600_000, "Grande vitesse"), 111);
  assert.equal(vitesseMoyenne([[0, 0], [0, 1]], 0, 3_600_000, "Bus", true), null);
  assert.equal(vitesseMoyenne([[0, 0], [0, 1]], 0, 3_600_000, "Inconnu", true), 111);
});

/** Encode un tracé [longitude, latitude] en « Google polyline » (précision 5). */
function encoder(trace: [number, number][]): string {
  let texte = "", lat0 = 0, lon0 = 0;
  const nombre = (n: number) => {
    let v = n < 0 ? ~(n << 1) : n << 1;
    while (v >= 0x20) { texte += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; }
    texte += String.fromCharCode(v + 63);
  };
  for (const [lon, lat] of trace) {
    const la = Math.round(lat * 1e5), lo = Math.round(lon * 1e5);
    nombre(la - lat0); nombre(lo - lon0); lat0 = la; lon0 = lo;
  }
  return texte;
}

test("vitesse d'un bus : calculée sur le tronçon entier, pas sur le bout coupé au créneau", () => {
  // Un bus : 2 km en 4 min (30 km/h). Le créneau ne garde que ses 10 dernières millisecondes.
  const trace: [number, number][] = [[7.7, 48.5], [7.7, 48.518]];
  const [s] = convertirSegments([{
    mode: "BUS", trips: [{ tripId: "B16", routeShortName: "16" }], from: { name: "A" }, to: { name: "B" },
    departure: "2026-12-11T07:00:00Z", arrival: "2026-12-11T07:04:00Z", polyline: "",
  }].map((x) => ({ ...x, polyline: encoder(trace) })));
  assert.equal(s.vitesseKmh, 30);
  const fin = s.arrivee, debut = fin - 10;
  const coupe = couperAuCreneau(s, debut, fin + 60_000);
  const [bus] = trainsMaintenant([coupe], fin - 5);
  assert.equal(bus.vitesseKmh, 30);
});

test("couperAuCreneau : tracé réduit au créneau, même position du train à chaque instant", () => {
  // Un TGV sans arrêt : 300 points en ligne droite sur ~200 km, en 1 h.
  const trace: [number, number][] = Array.from({ length: 300 }, (_, i) => [2 + i * 0.01, 48 + i * 0.002]);
  const s = { id: "T", nom: "TGV", genre: "TGV", depuis: "A", vers: "B", depart: 0, arrivee: 3_600_000, retardMin: 0, tempsReel: false, trace };
  const debut = 1_200_000, fin = debut + 180_000; // de la 20e à la 23e minute
  const c = couperAuCreneau(s, debut, fin);
  assert.ok(c.trace.length < 20, `tracé coupé (${c.trace.length} points)`);
  assert.equal(c.depart, debut);
  assert.equal(c.arrivee, fin);
  for (const t of [debut, debut + 60_000, debut + 125_000, fin]) {
    const a = pointSurTrace(s.trace, (t - s.depart) / (s.arrivee - s.depart));
    const b = pointSurTrace(c.trace, (t - c.depart) / (c.arrivee - c.depart));
    assert.ok(Math.abs(a.longitude - b.longitude) < 1e-4 && Math.abs(a.latitude - b.latitude) < 1e-4, `même position à ${t}`);
  }
  // Un tronçon entièrement dans le créneau reste tel quel.
  assert.equal(couperAuCreneau({ ...s, depart: debut, arrivee: fin }, debut, fin).trace.length, 300);
});

test("trains de proximité : S-Bahn, tram-trains et trains de banlieue, pas les RE ni les ICE", () => {
  for (const nom of ["S1", "S 12", "S52", "S5 (85123)", "S-Bahn 4"]) assert.equal(estTrainLocal(nom, "Régional"), true, nom);
  for (const nom of ["RE 4711", "RB41 (15943)", "MEX17 (19554)", "ICE 9575", "SE 12", "Sprinter"]) assert.equal(estTrainLocal(nom, "Régional"), false, nom);
  assert.equal(estTrainLocal("RER A", "Train de banlieue"), true);
  const trace = "_p~iF~ps|U_ulLnnqC_mqNvxq`@";
  const segments = convertirSegments([
    { mode: "REGIONAL_RAIL", trips: [{ tripId: "s52", displayName: "S52" }], departure: "2026-12-15T15:43:00Z", arrival: "2026-12-15T15:44:00Z", polyline: trace },
    { mode: "REGIONAL_RAIL", trips: [{ tripId: "re", displayName: "RE 1" }], departure: "2026-12-15T15:43:00Z", arrival: "2026-12-15T15:44:00Z", polyline: trace },
    { mode: "TRAM", trips: [{ tripId: "t", displayName: "S2" }], departure: "2026-12-15T15:43:00Z", arrival: "2026-12-15T15:44:00Z", polyline: trace },
  ]);
  assert.deepEqual(segments.map((s) => [s.id, s.local === true, s.urbain === true]), [["s52", true, false], ["re", false, false], ["t", false, true]]);
});
