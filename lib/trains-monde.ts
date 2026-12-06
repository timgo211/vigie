// Les trains en mouvement, partout où des horaires ouverts existent.
//
// Source : Transitous (https://transitous.org), service gratuit et
// communautaire qui rassemble les horaires ouverts du monde entier et les
// retards en direct quand ils existent. Il ne donne pas la position GPS des
// trains : il donne des "segments" (le train roule de la gare A à la gare B,
// de telle heure à telle heure, sur tel tracé). On en déduit la position
// en avançant le long du tracé selon l'heure : c'est une ESTIMATION.
//
// Ce fichier ne contient que la logique (testable sans réseau).
import { distanceKm } from "./distance.ts";
import { capVers } from "./vol.ts";

/** Un tronçon parcouru par un train entre deux arrêts. */
export type SegmentTrain = {
  id: string;
  nom: string;
  /** Type de train en clair (TGV / grande vitesse, régional…). */
  genre: string;
  depuis: string;
  vers: string;
  /** Heures de départ et d'arrivée du tronçon, retards compris (ms). */
  depart: number;
  arrivee: number;
  /** Retard en minutes (0 si à l'heure ou inconnu). */
  retardMin: number;
  /** true si un retard en direct est connu pour ce train. */
  tempsReel: boolean;
  /** Le tracé : liste de [longitude, latitude]. */
  trace: [number, number][];
};

/** Un train à sa position estimée maintenant. */
export type Train = Omit<SegmentTrain, "trace"> & { latitude: number; longitude: number; cap: number };

/** Les modes Transitous qui sont des trains (pas les bus, trams, métros). */
const GENRES: Record<string, string> = {
  HIGHSPEED_RAIL: "Grande vitesse",
  LONG_DISTANCE: "Grandes lignes",
  NIGHT_RAIL: "Train de nuit",
  REGIONAL_FAST_RAIL: "Régional rapide",
  REGIONAL_RAIL: "Régional",
  RAIL: "Train",
  SUBURBAN: "Train de banlieue",
};

/** Décode un tracé au format "Google polyline" en [longitude, latitude]. */
export function decoderTrace(texte: string, precision = 5): [number, number][] {
  const facteur = 10 ** precision;
  const points: [number, number][] = [];
  let i = 0, lat = 0, lon = 0;
  while (i < texte.length) {
    for (const coord of [0, 1]) {
      let resultat = 0, decalage = 0, octet: number;
      do {
        octet = texte.charCodeAt(i++) - 63;
        resultat |= (octet & 0x1f) << decalage;
        decalage += 5;
      } while (octet >= 0x20 && i < texte.length);
      const delta = resultat & 1 ? ~(resultat >> 1) : resultat >> 1;
      if (coord === 0) lat += delta; else lon += delta;
    }
    points.push([lon / facteur, lat / facteur]);
  }
  return points;
}

type SegmentBrut = {
  trips?: { tripId?: string; displayName?: string; routeShortName?: string }[];
  mode?: string;
  from?: { name?: string };
  to?: { name?: string };
  departure?: string;
  arrival?: string;
  scheduledDeparture?: string;
  realTime?: boolean;
  polyline?: string;
};

/** Convertit la réponse de Transitous (/api/v6/map/trips) en tronçons de trains. */
export function convertirSegments(reponse: unknown, precision = 5): SegmentTrain[] {
  if (!Array.isArray(reponse)) return [];
  const segments: SegmentTrain[] = [];
  for (const s of reponse as SegmentBrut[]) {
    const genre = s.mode ? GENRES[s.mode] : undefined;
    const voyage = s.trips?.[0];
    if (!genre || !voyage?.tripId || !s.polyline) continue;
    const depart = Date.parse(s.departure ?? "");
    const arrivee = Date.parse(s.arrival ?? "");
    const prevu = Date.parse(s.scheduledDeparture ?? "");
    if (Number.isNaN(depart) || Number.isNaN(arrivee) || arrivee <= depart) continue;
    const trace = decoderTrace(s.polyline, precision);
    if (trace.length < 2) continue;
    segments.push({
      id: voyage.tripId,
      nom: (voyage.displayName ?? voyage.routeShortName ?? "").trim() || "Train",
      genre,
      depuis: s.from?.name ?? "?",
      vers: s.to?.name ?? "?",
      depart,
      arrivee,
      retardMin: Number.isNaN(prevu) ? 0 : Math.max(0, Math.round((depart - prevu) / 60_000)),
      tempsReel: s.realTime === true,
      trace,
    });
  }
  return segments;
}

/** Position le long du tracé, à la fraction donnée (0 = début, 1 = fin) de sa longueur. */
export function pointSurTrace(trace: [number, number][], fraction: number): { longitude: number; latitude: number; cap: number } {
  const pt = (p: [number, number]) => ({ longitude: p[0], latitude: p[1] });
  const longueurs = trace.slice(1).map((p, i) => distanceKm(pt(trace[i]), pt(p)));
  const total = longueurs.reduce((a, b) => a + b, 0);
  let reste = Math.min(1, Math.max(0, fraction)) * total;
  for (let i = 0; i < longueurs.length; i++) {
    if (reste <= longueurs[i] || i === longueurs.length - 1) {
      const t = longueurs[i] > 0 ? Math.min(1, reste / longueurs[i]) : 0;
      const [a, b] = [trace[i], trace[i + 1]];
      return {
        longitude: a[0] + (b[0] - a[0]) * t,
        latitude: a[1] + (b[1] - a[1]) * t,
        cap: capVers(pt(a), pt(b)),
      };
    }
    reste -= longueurs[i];
  }
  return { ...pt(trace[0]), cap: 0 };
}

/** Les trains qui roulent à l'instant donné, à leur position estimée. */
export function trainsMaintenant(segments: SegmentTrain[], maintenant: number): Train[] {
  const trains = new Map<string, Train>();
  for (const s of segments) {
    if (maintenant < s.depart || maintenant > s.arrivee || trains.has(s.id)) continue;
    const { trace, ...reste } = s;
    const position = pointSurTrace(trace, (maintenant - s.depart) / (s.arrivee - s.depart));
    trains.set(s.id, { ...reste, ...position });
  }
  return [...trains.values()];
}
