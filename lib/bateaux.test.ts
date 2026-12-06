// Tests de la lecture des messages AIS. Lancer avec : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { appliquerMessage, bateauxDansZone, lireZone, typeDeNavire, type Bateau } from "./bateaux.ts";

const position = {
  MessageType: "PositionReport",
  MetaData: { MMSI: 227000001, ShipName: "BELLE ILE@@@  " },
  Message: { PositionReport: { Latitude: 47.3, Longitude: -3.1, Sog: 12.5, Cog: 80, TrueHeading: 82 } },
};

test("un rapport de position crée un bateau", () => {
  const bateaux = new Map<number, Bateau>();
  assert.equal(appliquerMessage(bateaux, position, 1000), true);
  assert.deepEqual(bateaux.get(227000001), {
    mmsi: 227000001, nom: "BELLE ILE", destination: null, type: null,
    latitude: 47.3, longitude: -3.1, vitesse: 12.5, cap: 82, vuLe: 1000,
  });
});

test("les données statiques complètent la fiche", () => {
  const bateaux = new Map<number, Bateau>();
  appliquerMessage(bateaux, position);
  appliquerMessage(bateaux, {
    MessageType: "ShipStaticData",
    MetaData: { MMSI: 227000001 },
    Message: { ShipStaticData: { Name: "BELLE ILE", Destination: "LE PALAIS@@", Type: 60 } },
  });
  const b = bateaux.get(227000001)!;
  assert.equal(b.destination, "LE PALAIS");
  assert.equal(b.type, "Passagers");
  // Une nouvelle position garde le nom, le type et la destination.
  appliquerMessage(bateaux, position);
  assert.equal(bateaux.get(227000001)!.type, "Passagers");
});

test("valeurs AIS inconnues : cap 511, vitesse 102,3, position 91/181", () => {
  const bateaux = new Map<number, Bateau>();
  appliquerMessage(bateaux, {
    MetaData: { MMSI: 1 },
    Message: { StandardClassBPositionReport: { Latitude: 43, Longitude: 5, Sog: 102.3, Cog: 360, TrueHeading: 511 } },
  });
  assert.equal(bateaux.get(1)!.cap, null);
  assert.equal(bateaux.get(1)!.vitesse, null);
  assert.equal(
    appliquerMessage(bateaux, { MetaData: { MMSI: 2 }, Message: { PositionReport: { Latitude: 91, Longitude: 181 } } }),
    false,
  );
});

test("filtre par zone et par âge", () => {
  const bateaux: Bateau[] = [
    { mmsi: 1, nom: null, latitude: 47, longitude: -3, vitesse: null, cap: null, destination: null, type: null, vuLe: 1000 },
    { mmsi: 2, nom: null, latitude: 10, longitude: 10, vitesse: null, cap: null, destination: null, type: null, vuLe: 1000 },
    { mmsi: 3, nom: null, latitude: 47, longitude: -3, vitesse: null, cap: null, destination: null, type: null, vuLe: 0 },
  ];
  const zone = { latMin: 46, latMax: 48, lonMin: -4, lonMax: -2 };
  assert.deepEqual(bateauxDansZone(bateaux, zone, 500, 1200).map((b) => b.mmsi), [1]);
});

test("lit une zone valide et refuse une zone invalide", () => {
  assert.deepEqual(lireZone(new URLSearchParams("latMin=46&latMax=48&lonMin=-4&lonMax=-2")), {
    latMin: 46, latMax: 48, lonMin: -4, lonMax: -2,
  });
  assert.equal(lireZone(new URLSearchParams("latMin=48&latMax=46&lonMin=-4&lonMax=-2")), null);
  assert.equal(lireZone(new URLSearchParams("latMin=46")), null);
});

test("traduit les types de navire", () => {
  assert.equal(typeDeNavire(72), "Cargo");
  assert.equal(typeDeNavire(37), "Plaisance");
  assert.equal(typeDeNavire(undefined), null);
});
