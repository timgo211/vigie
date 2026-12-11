// Bus et trams avec leur VRAIE position GPS, pour les réseaux qui la publient
// en données ouvertes (flux GTFS-RT « VehiclePosition »).
//
// Pourquoi : Transitous n'a pas tous les réseaux urbains (par exemple, la TaM
// de Montpellier n'y est pas). Ici, on lit directement le flux du réseau.
//
// Ce fichier ne contient que la logique (testable sans réseau).
import { unzipSync, strFromU8 } from "fflate";
import realtime from "gtfs-realtime-bindings";
import type { Zone } from "./bateaux.ts";
import { lireCSV } from "./trains.ts";
import { vitessePlausible, type Train } from "./trains-monde.ts";

const { FeedMessage } = realtime.transit_realtime;

/** Un réseau urbain qui publie ses positions GPS. */
export type ReseauGps = {
  id: string;
  nom: string;
  /** La zone couverte (on n'appelle le flux que si la carte la touche). */
  zone: Zone;
  /** Flux GTFS-RT des positions. */
  positions: string;
  /** GTFS statique (pour le nom et le type des lignes, et la destination). */
  gtfs: string;
  /** Page de la source et licence (à citer). */
  source: string;
};

export const RESEAUX_GPS: ReseauGps[] = [
  {
    id: "tam",
    nom: "TaM Montpellier",
    zone: { latMin: 43.45, latMax: 43.8, lonMin: 3.6, lonMax: 4.15 },
    positions: "https://gtfsproxy.e-tam.fr/COMMON/VehiclePosition.pb",
    gtfs: "https://gtfsproxy.e-tam.fr/COMMON/GTFS.zip",
    source: "https://transport.data.gouv.fr/datasets/offre-de-transport-tam-en-temps-reel-gtfs-rt-urbain-et-suburbain",
  },
];

/** Les réseaux dont la zone touche celle de la carte. */
export function reseauxDansZone(zone: Zone, reseaux = RESEAUX_GPS): ReseauGps[] {
  return reseaux.filter((r) =>
    r.zone.latMin <= zone.latMax && r.zone.latMax >= zone.latMin && r.zone.lonMin <= zone.lonMax && r.zone.lonMax >= zone.lonMin);
}

/** Ce qu'on retient du GTFS statique : lignes et destinations des voyages. */
export type InfosReseau = {
  lignes: Map<string, { nom: string; type: number }>;
  destinations: Map<string, { ligne: string; vers: string }>;
};

/** Lit routes.txt et trips.txt dans le zip GTFS. */
export function lireInfosReseau(zip: Uint8Array): InfosReseau {
  const fichiers = unzipSync(zip, { filter: (f) => f.name === "routes.txt" || f.name === "trips.txt" });
  const lignes = new Map<string, { nom: string; type: number }>();
  for (const r of lireCSV(strFromU8(fichiers["routes.txt"] ?? new Uint8Array()))) {
    lignes.set(r.route_id, { nom: (r.route_short_name || r.route_long_name || r.route_id).trim(), type: Number(r.route_type) });
  }
  const destinations = new Map<string, { ligne: string; vers: string }>();
  for (const t of lireCSV(strFromU8(fichiers["trips.txt"] ?? new Uint8Array()))) {
    destinations.set(t.trip_id, { ligne: t.route_id, vers: (t.trip_headsign ?? "").trim() });
  }
  return { lignes, destinations };
}

/** Type de ligne GTFS → genre affiché. */
function genreDeType(type: number | undefined): string {
  if (type === 0 || (type !== undefined && type >= 900 && type < 1000)) return "Tram";
  if (type === 1 || type === 401 || type === 402) return "Métro";
  return "Bus";
}

/** Convertit un horodatage protobuf (nombre ou "Long") en millisecondes. */
function enMs(valeur: unknown): number | null {
  const n = Number(valeur);
  return Number.isFinite(n) && n > 0 ? n * 1000 : null;
}

/** Positions de plus de 5 minutes : véhicule sans doute arrêté au dépôt. */
const AGE_MAX_MS = 5 * 60_000;

/** Décode le flux GTFS-RT et donne les véhicules de la zone, comme des « trains » urbains. */
export function convertirPositions(
  donnees: Uint8Array, reseau: ReseauGps, infos: InfosReseau | null, zone: Zone, maintenant = Date.now(),
): Train[] {
  const flux = FeedMessage.decode(donnees);
  const vehicules: Train[] = [];
  for (const e of flux.entity) {
    const v = e.vehicle;
    const p = v?.position;
    if (!v || !p || typeof p.latitude !== "number" || typeof p.longitude !== "number") continue;
    if (p.latitude < zone.latMin || p.latitude > zone.latMax || p.longitude < zone.lonMin || p.longitude > zone.lonMax) continue;
    const vuLe = enMs(v.timestamp) ?? enMs(flux.header?.timestamp) ?? maintenant;
    if (maintenant - vuLe > AGE_MAX_MS) continue;
    const voyage = v.trip?.tripId ? infos?.destinations.get(v.trip.tripId) : undefined;
    const idLigne = v.trip?.routeId || voyage?.ligne || "";
    const ligne = infos?.lignes.get(idLigne);
    const genre = genreDeType(ligne?.type);
    const nomLigne = ligne?.nom || idLigne;
    const idVehicule = v.vehicle?.id || v.vehicle?.label || e.id;
    vehicules.push({
      id: `gps-${reseau.id}-${idVehicule}`,
      nom: nomLigne ? `${genre} ${nomLigne}` : genre,
      genre,
      depuis: "",
      vers: voyage?.vers || "",
      depart: vuLe,
      arrivee: vuLe,
      retardMin: 0,
      tempsReel: true,
      urbain: true,
      gps: reseau.nom,
      latitude: p.latitude,
      longitude: p.longitude,
      // Pas de cap annoncé : null (l'appli le déduit du déplacement).
      cap: typeof p.bearing === "number" && p.bearing > 0 ? p.bearing : null,
      vitesseKmh: typeof p.speed === "number" && vitessePlausible(Math.round(p.speed * 3.6), genre, true) ? Math.round(p.speed * 3.6) : null, // GPS farfelu : ignoré
    });
  }
  return vehicules;
}
