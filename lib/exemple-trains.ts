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
