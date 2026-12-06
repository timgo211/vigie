// Tests de la vue Espace (calculs). Lancer avec : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { astres, compteARebours, convertirLancements, lireSatellites, orbite, phaseLune, pointTerre, positionSatellite, versScene } from "./espace.ts";
import { lancementsExemple, satellitesExemple } from "./exemple-espace.ts";

test("versScene : l'axe des pôles est vers le haut", () => {
  assert.deepEqual(versScene(0, 0, 1), [0, 1, -0]);
  assert.deepEqual(versScene(0, 2, 0, 0.5), [0, 0, -1]);
  const pole = pointTerre(90, 0);
  assert.ok(Math.abs(pole[1] - 1) < 1e-9);
});

test("astres : directions unitaires, distances plausibles", () => {
  const a = astres(new Date("2026-12-06T18:00:00Z"));
  for (const x of [a.soleil, a.lune, ...a.planetes]) assert.ok(Math.abs(Math.hypot(...x.dir) - 1) < 1e-9, x.nom);
  assert.ok(a.lune.distanceKm > 350_000 && a.lune.distanceKm < 410_000);
  assert.ok(a.soleil.distanceKm > 147e6 && a.soleil.distanceKm < 153e6);
  assert.equal(a.planetes.length, 7);
  assert.equal(typeof phaseLune(new Date()), "string");
});

test("satellites : ISS à environ 400 km, 7,7 km/s ; orbite fermée", () => {
  const sats = lireSatellites(satellitesExemple(), "stations");
  assert.equal(sats.length, 4);
  assert.equal(lireSatellites({ pas: "une liste" }, "x").length, 0);
  const iss = sats.find((s) => s.id === 25544)!;
  const p = positionSatellite(iss, new Date())!;
  assert.ok(p.altitudeKm > 300 && p.altitudeKm < 500, String(p.altitudeKm));
  assert.ok(p.vitesseKms > 7.4 && p.vitesseKms < 7.9);
  assert.ok(Math.hypot(...p.scene) > 1.04 && Math.hypot(...p.scene) < 1.09);
  const o = orbite(iss, new Date(), 60);
  assert.equal(o.length, 61);
  const [debut, fin] = [o[0], o[60]];
  assert.ok(Math.hypot(debut[0] - fin[0], debut[1] - fin[1], debut[2] - fin[2]) < 0.05); // un tour revient au départ
  const gps = positionSatellite(sats.find((s) => s.id === 36585)!, new Date())!;
  assert.ok(gps.altitudeKm > 19_000 && gps.altitudeKm < 21_500);
});

test("lancements : tri, statut en clair, en vol, pas de tir", () => {
  const l = convertirLancements(lancementsExemple());
  assert.equal(l.length, 3); // celui sans date est ignoré
  assert.equal(l[0].id, "c"); // le plus tôt d'abord
  assert.equal(l[0].enVol, true);
  assert.equal(l[0].statut, "En vol");
  assert.equal(l[1].statut, "Prêt (feu vert)");
  assert.equal(l[1].latitude, 28.5618);
  assert.equal(l[2].orbite, "MEO");
  assert.equal(compteARebours(Date.now() + 90 * 60_000 + 30_000), "dans 1 h 30 min");
  assert.match(compteARebours(Date.now() - 5 * 60_000 - 1000), /^il y a 5 min$/);
});

test("fiche d'identité des satellites et filtres des lancements", async () => {
  const { lireSatellites, convertirLancements } = await import("./espace.ts");
  const { satellitesExemple, lancementsExemple } = await import("./exemple-espace.ts");
  const sats = lireSatellites(satellitesExemple(), "stations");
  const iss = sats.find((s) => s.id === 25544)!;
  assert.equal(iss.pays, "Station spatiale internationale");
  assert.equal(iss.typeObjet, "Satellite");
  assert.equal(iss.annee, 1998);
  assert.equal(iss.base, "Baïkonour");
  assert.equal(sats.find((s) => s.id === 48274)!.pays, "Chine");
  const l = convertirLancements(lancementsExemple());
  const ariane = l.find((x) => x.operateur === "Arianespace")!;
  assert.equal(ariane.typeMission, "Navigation");
  assert.equal(ariane.typeAgence, "Entreprise");
  assert.equal(ariane.pays, "Guyane (France)");
});
