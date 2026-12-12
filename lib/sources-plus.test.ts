// Tests des sources en plus (METAR, Planespotters, adsb.lol, Digitraffic, GFW, API SNCF).
import { test } from "node:test";
import assert from "node:assert/strict";
import { convertirMetar } from "./metar.ts";
import { convertirAeroportHexdb, convertirPlanespotters, convertirRouteHexdb, convertirRouteset } from "./vol-plus.ts";
import { centreEtRayon, convertirDigitraffic, fusionnerBateaux, toucheDigitraffic } from "./digitraffic.ts";
import { convertirEscales, idDepuisRecherche, idsDepuisRecherche } from "./gfw.ts";
import { convertirDepartsSncf, heureParis } from "./sncf-api.ts";
import * as ex from "./exemple-sources.ts";

test("METAR en clair", () => {
  const m = convertirMetar(ex.metarExemple())!;
  assert.equal(m.temperature, 10);
  assert.equal(m.ventDirection, 320);
  assert.equal(m.rafalesNoeuds, 25);
  assert.equal(m.visibilite, "10 km ou plus");
  assert.deepEqual(m.nuages, ["Fragmenté à 1010 m", "Couvert à 3960 m"]);
  assert.equal(m.categorie, "VFR");
  assert.equal(convertirMetar([]), null);
  assert.equal(convertirMetar([{ ...ex.metarExemple()[0], wdir: "VRB" }])!.ventDirection, "variable");
});

test("Planespotters : photo, lien et photographe", () => {
  assert.deepEqual(convertirPlanespotters(ex.planespottersExemple()), { miniature: "https://t.plnspttrs.net/a_280.jpg", lien: "https://www.planespotters.net/photo/1/x", photographe: "Jean Dupont" });
  assert.equal(convertirPlanespotters({ photos: [] }), null);
});

test("adsb.lol : route seulement si plausible", () => {
  const r = convertirRouteset(ex.routesetExemple())!;
  assert.equal(r.depart.iata, "CDG");
  assert.equal(r.arrivee.icao, "FMEE");
  assert.equal(convertirRouteset(ex.routesetExemple(false)), null);
  assert.equal(convertirRouteset([{ callsign: "X", airport_codes: "unknown", _airports: [] }]), null);
  // En dernier recours, on garde aussi une route peu plausible (l'appli la vérifie ensuite).
  assert.equal(convertirRouteset(ex.routesetExemple(false), true)!.arrivee.iata, "RUN");
});

test("hexdb.io : route d'après l'indicatif (ACA802) et détails de l'aéroport", () => {
  assert.deepEqual(convertirRouteHexdb({ flight: "ACA802", route: "CYUL-LSGG", updatetime: 1700000000 }), { depart: "CYUL", arrivee: "LSGG" });
  assert.deepEqual(convertirRouteHexdb({ flight: "X", route: "LFPG-LFML-LFMN" }), { depart: "LFPG", arrivee: "LFMN" });
  assert.equal(convertirRouteHexdb({ status: "404", error: "Route not found" }), null);
  assert.equal(convertirRouteHexdb("n/a"), null);
  assert.equal(convertirRouteHexdb({ route: "LSGG-LSGG" }), null);
  const geneve = convertirAeroportHexdb({ airport: "Geneva International Airport", country_code: "CH", iata: "GVA", icao: "LSGG", latitude: 46.2381, longitude: 6.1089, region_name: "Geneva" })!;
  assert.equal(geneve.iata, "GVA");
  assert.equal(geneve.latitude, 46.2381);
  assert.equal(convertirAeroportHexdb({ status: "404" }), null);
});

test("Digitraffic : zone, conversion, fusion avec Open Waters", () => {
  const helsinki = { latMin: 60, latMax: 60.3, lonMin: 24.7, lonMax: 25.3 };
  assert.equal(toucheDigitraffic(helsinki), true);
  assert.equal(toucheDigitraffic({ latMin: 43, latMax: 44, lonMin: 3, lonMax: 4 }), false);
  assert.ok(centreEtRayon(helsinki).rayonKm >= 17 && centreEtRayon(helsinki).rayonKm <= 30);
  const b = convertirDigitraffic(ex.digitrafficExemple(1000) as unknown as Parameters<typeof convertirDigitraffic>[0], new Map([[276504000, { name: "SILJA SERENADE ", shipType: 60, destination: "STOCKHOLM" }]]), helsinki);
  assert.equal(b.length, 2); // le 3e est hors zone
  assert.equal(b[0].nom, "SILJA SERENADE");
  assert.equal(b[0].cap, 103);
  assert.equal(b[1].cap, 200); // heading 511 inconnu → route sur le fond
  const ow = { ...b[0], nom: null, vuLe: 500, destination: null, type: "Passagers" };
  const f = fusionnerBateaux([ow], b);
  assert.equal(f.length, 2);
  assert.equal(f.find((x) => x.mmsi === 276504000)!.nom, "SILJA SERENADE");
});

test("Global Fishing Watch : id du navire et escales", () => {
  assert.equal(idDepuisRecherche({ entries: [{ selfReportedInfo: [{ id: "a", ssvid: "1" }, { id: "b", ssvid: "227000001" }] }] }, 227000001), "b");
  assert.equal(idDepuisRecherche({ entries: [] }, 1), null);
  assert.deepEqual(idsDepuisRecherche({ entries: [{ selfReportedInfo: [{ id: "a", ssvid: "9" }] }, { selfReportedInfo: [{ id: "b", ssvid: "9" }, { id: "c", ssvid: "8" }] }] }, 9), ["a", "b"]);
  const e = convertirEscales(ex.escalesExemple());
  assert.equal(e.length, 2);
  assert.equal(e[0].port, "PORTSMOUTH"); // la plus récente d'abord
  assert.equal(e[1].pays, "FRA");
});

test("API SNCF : heure de Paris, retard, direction, supprimé", () => {
  assert.equal(heureParis("20261206T184000"), Date.UTC(2026, 11, 6, 17, 40)); // hiver : UTC+1
  assert.equal(heureParis("20260706T090000"), Date.UTC(2026, 6, 6, 7, 0)); // été : UTC+2
  assert.equal(heureParis("n'importe quoi"), null);
  const d = convertirDepartsSncf(ex.departsSncfExemple());
  assert.equal(d.length, 2);
  const ter = d.find((x) => x.numero === "886717")!;
  assert.equal(ter.retardMin, 5);
  assert.equal(ter.destination, "Lyon Part Dieu");
  assert.equal(d.find((x) => x.numero === "6168")!.supprime, true);
});

test("metarDepuisTexte : fichier texte NOAA (secours)", async () => {
  const { metarDepuisTexte } = await import("./metar.ts");
  const m = metarDepuisTexte("2026/12/07 05:00\nLFPG 070500Z 22012G25KT 9999 BKN015 OVC030 08/M02 Q1013 NOSIG\n")!;
  assert.equal(m.brut.slice(0, 4), "LFPG");
  assert.equal(m.heure, Date.UTC(2026, 11, 7, 5, 0));
  assert.equal(m.ventDirection, 220);
  assert.equal(m.ventNoeuds, 12);
  assert.equal(m.rafalesNoeuds, 25);
  assert.equal(m.temperature, 8);
  assert.equal(m.pointRosee, -2);
  assert.equal(m.qnh, 1013);
  assert.equal(m.visibilite, "10 km ou plus");
  assert.deepEqual(m.nuages, ["Fragmenté à 460 m", "Couvert à 910 m"]);
  const us = metarDepuisTexte("2026/12/07 05:00\nKJFK 070451Z VRB03KT 3000 M01/M03 A2992\n")!;
  assert.equal(us.ventDirection, "variable");
  assert.equal(us.qnh, 1013);
  assert.equal(us.visibilite, "3,0 km");
  assert.equal(metarDepuisTexte("n'importe quoi"), null);
});
