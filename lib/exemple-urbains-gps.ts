// Données d'exemple (mode démo, sans réseau) : 3 véhicules TaM autour de la Comédie.
import realtime from "gtfs-realtime-bindings";
import { zipSync, strToU8 } from "fflate";
import type { Zone } from "./bateaux.ts";
import type { Train } from "./trains-monde.ts";
import { convertirPositions, lireInfosReseau, RESEAUX_GPS } from "./urbains-gps.ts";

const { FeedMessage } = realtime.transit_realtime;

export function fluxExemple(maintenant = Date.now()): Uint8Array {
  const t = Math.floor(maintenant / 1000);
  // Les véhicules avancent un peu à chaque appel (pour voir le mouvement).
  const d = ((maintenant / 1000) % 600) / 600 * 0.01;
  return FeedMessage.encode(FeedMessage.fromObject({
    header: { gtfsRealtimeVersion: "2.0", timestamp: t },
    entity: [
      { id: "1", vehicle: { trip: { tripId: "T1-A", routeId: "1" }, vehicle: { id: "2041" }, position: { latitude: 43.6085 + d, longitude: 3.8797, bearing: 10, speed: 8 }, timestamp: t } },
      { id: "2", vehicle: { trip: { tripId: "T2-B", routeId: "2" }, vehicle: { id: "2102" }, position: { latitude: 43.6047, longitude: 3.8810 + d }, timestamp: t } },
      { id: "3", vehicle: { trip: { tripId: "B6-A", routeId: "6" }, vehicle: { id: "651" }, position: { latitude: 43.6110, longitude: 3.8720, bearing: 200, speed: 5 }, timestamp: t } },
    ],
  })).finish();
}

export function gtfsExemple(): Uint8Array {
  return zipSync({
    "routes.txt": strToU8("route_id,route_short_name,route_long_name,route_type\n1,1,Mosson - Odysseum,0\n2,2,Jacou - Saint-Jean-de-Védas,0\n6,6,Pas du Loup - Euromédecine,3\n"),
    "trips.txt": strToU8("route_id,service_id,trip_id,trip_headsign\n1,S,T1-A,Odysseum\n2,S,T2-B,Jacou\n6,S,B6-A,Euromédecine\n"),
  });
}

export function vehiculesGpsExemple(zone: Zone): Train[] {
  return convertirPositions(fluxExemple(), RESEAUX_GPS[0], lireInfosReseau(gtfsExemple()), zone);
}
