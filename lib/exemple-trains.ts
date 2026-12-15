// Données SNCF d'exemple, au vrai format (zip GTFS et flux GTFS-RT).
// Elles servent aux tests et au mode démo (TRAINS_DEMO=1).
import { zipSync, strToU8 } from "fflate";
import realtime from "gtfs-realtime-bindings";

const { FeedMessage } = realtime.transit_realtime;

const STOPS = `stop_id,stop_name,stop_desc,stop_lat,stop_lon,zone_id,stop_url,location_type,parent_station
StopArea:OCE87391003,"Paris Montparnasse",,48.84,2.3195,,,1,
StopPoint:OCETGV INOUI-87391003,"Paris Montparnasse",,48.84,2.3195,,,0,StopArea:OCE87391003
StopArea:OCE87394007,"Chartres",,48.4484,1.4813,,,1,
StopArea:OCE87571000,"Rennes",,48.1035,-1.6722,,,1,
StopArea:OCE87393009,"Versailles Chantiers",,48.7955,2.1353,,,1,
StopPoint:OCECar TER-87393009,"Versailles Chantiers",,48.7955,2.1353,,,0,StopArea:OCE87393009
StopPoint:OCETrain TER-87393009,"Versailles Chantiers",,48.7955,2.1353,,,0,StopArea:OCE87393009
StopArea:OCE87720045,"Domblans Halte Routière",,46.765,5.596,,,1,
StopPoint:OCECar TER-87720045,"Domblans Halte Routière",,46.765,5.596,,,0,StopArea:OCE87720045
`;

/** Un petit zip GTFS avec 4 gares. */
export function gtfsExemple(): Uint8Array {
  return zipSync({ "stops.txt": strToU8(STOPS) });
}

/** Un flux Trip Updates : un TGV en retard, un TER supprimé, autour de `maintenant`. */
export function tripUpdatesExemple(maintenant = Date.now()): Uint8Array {
  const s = (ms: number) => Math.floor(ms / 1000);
  const min = 60_000;
  return FeedMessage.encode(FeedMessage.fromObject({
    header: { gtfsRealtimeVersion: "2.0", timestamp: s(maintenant) },
    entity: [
      {
        id: "1",
        tripUpdate: {
          trip: { tripId: "OCESN8601F1234567:2026-12-06" },
          stopTimeUpdate: [
            { stopId: "StopPoint:OCETGV INOUI-87391003", departure: { time: s(maintenant + 20 * min), delay: 600 } },
            { stopId: "StopPoint:OCETGV INOUI-87571000", arrival: { time: s(maintenant + 110 * min), delay: 600 } },
          ],
        },
      },
      {
        id: "2",
        tripUpdate: {
          trip: { tripId: "OCESN16753F7654321:2026-12-06", scheduleRelationship: 3 },
          stopTimeUpdate: [
            { stopId: "StopPoint:OCETrain TER-87391003", departure: { time: s(maintenant + 5 * min), delay: 0 } },
            { stopId: "StopPoint:OCETrain TER-87393009", arrival: { time: s(maintenant + 25 * min) } },
            { stopId: "StopPoint:OCETrain TER-87394007", arrival: { time: s(maintenant + 65 * min) } },
          ],
        },
      },
    ],
  })).finish();
}

/** Un flux Service Alerts : une alerte sur le TER supprimé. */
export function alertesExemple(maintenant = Date.now()): Uint8Array {
  return FeedMessage.encode(FeedMessage.fromObject({
    header: { gtfsRealtimeVersion: "2.0", timestamp: Math.floor(maintenant / 1000) },
    entity: [
      {
        id: "a1",
        alert: {
          informedEntity: [{ trip: { tripId: "OCESN16753F7654321:2026-12-06" } }],
          headerText: { translation: [{ text: "Train supprimé : panne de matériel", language: "fr" }] },
          descriptionText: { translation: [{ text: "Le TER 16753 ne circulera pas.", language: "fr" }] },
        },
      },
      {
        id: "a2",
        alert: {
          informedEntity: [{ stopId: "StopArea:OCE87571000" }],
          headerText: { translation: [{ text: "Travaux en gare de Rennes", language: "fr" }] },
        },
      },
    ],
  })).finish();
}

/** Deux trains et un bus d'exemple en mouvement (mode démo, sans réseau). */
export function segmentsExemple(maintenant = Date.now()): import("./trains-monde.ts").SegmentTrain[] {
  const debut = maintenant - 20 * 60_000;
  return [
    {
      id: "demo-1", nom: "TER 3105", genre: "Régional", depuis: "Paris Saint-Lazare", vers: "Rouen Rive Droite",
      depart: debut, arrivee: debut + 70 * 60_000, retardMin: 4, tempsReel: true,
      trace: [[2.325, 48.876], [2.0, 48.99], [1.5, 49.1], [1.094, 49.449]],
    },
    {
      id: "demo-2", nom: "IC 3301", genre: "Grandes lignes", depuis: "Le Havre", vers: "Paris Saint-Lazare",
      depart: debut, arrivee: debut + 120 * 60_000, retardMin: 0, tempsReel: false,
      trace: [[0.125, 49.493], [0.6, 49.5], [1.094, 49.449], [2.325, 48.876]],
    },
    {
      // Un tram-train (ligne « S52 », train de proximité) : caché de loin, petit de près.
      id: "demo-s52", nom: "S52", genre: "Régional", depuis: "Paris Saint-Lazare", vers: "Saint-Germain-en-Laye",
      depart: debut, arrivee: debut + 40 * 60_000, retardMin: 0, tempsReel: true, local: true,
      trace: [[2.325, 48.876], [2.2, 48.89], [2.094, 48.898]],
    },
    {
      // Un bus dans Paris (boulevard Saint-Michel, vers le nord), pour le cockpit en ville.
      id: "demo-bus", nom: "38", genre: "Bus", depuis: "Port-Royal", vers: "Gare du Nord",
      depart: maintenant - 3 * 60_000, arrivee: maintenant + 8 * 60_000, retardMin: 0, tempsReel: true,
      trace: [[2.3383, 48.8396], [2.3417, 48.8487], [2.3451, 48.8578]], urbain: true, couleur: "#e2007a",
    },
  ];
}
