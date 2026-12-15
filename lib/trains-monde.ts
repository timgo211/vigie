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
import { couleurLigne } from "./maquettes.ts";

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
  /** true pour les transports urbains (bus, tram, métro…), qui ont leur propre filtre. */
  urbain?: boolean;
  /** Couleur de la ligne (« #rrggbb »), si les horaires la donnent. */
  couleur?: string;
  /**
   * true pour un train de proximité (S-Bahn, tram-train, train de banlieue) : petite icône,
   * montrée seulement de près. Autour de Karlsruhe, des dizaines de S1, S2, S5… couvraient la carte.
   */
  local?: boolean;
  /**
   * Vitesse moyenne sur le tronçon ENTIER (km/h), calculée avant toute découpe au créneau :
   * un bout de tronçon de quelques millisecondes donnerait une vitesse absurde.
   */
  vitesseKmh?: number | null;
};

/** Un train à sa position estimée maintenant. */
export type Train = Omit<SegmentTrain, "trace"> & {
  latitude: number; longitude: number;
  /** Cap en degrés ; null si inconnu (véhicule GPS qui ne l'annonce pas). */
  cap: number | null;
  /** Nom du réseau si la position vient d'un vrai GPS (sinon : position estimée). */
  gps?: string;
  /** Vitesse moyenne ESTIMÉE sur le tronçon en cours, en km/h (null si incalculable). */
  vitesseKmh: number | null;
};

/** Longueur d'un tracé, en kilomètres. */
export function longueurTrace(trace: [number, number][]): number {
  let total = 0;
  for (let i = 1; i < trace.length; i++) {
    total += distanceKm({ longitude: trace[i - 1][0], latitude: trace[i - 1][1] }, { longitude: trace[i][0], latitude: trace[i][1] });
  }
  return total;
}

/**
 * Vitesse maximale crédible (km/h) par genre de véhicule. Au-delà, les horaires,
 * le tracé ou le GPS se trompent : on n'affiche rien et on n'en fait pas un record.
 */
export const VITESSE_MAX_PAR_GENRE: Record<string, number> = {
  "Grande vitesse": 360,
  "Grandes lignes": 320,
  "Train de nuit": 250,
  "Train": 250,
  "Régional rapide": 230,
  "Régional": 200,
  "Train de banlieue": 180,
  "Car": 130,
  "Bus": 100,
  "Tram": 100,
  "Métro": 110,
  "Funiculaire": 50,
  "Téléphérique": 50,
  "Navette fluviale": 60,
};
/** Plafond quand le genre est inconnu : le plus rapide des trains / des transports urbains. */
const VITESSE_MAX_TRAIN = 360;
const VITESSE_MAX_URBAIN = 130;

/** true si la vitesse est crédible pour ce genre de véhicule. */
export function vitessePlausible(v: number, genre?: string, urbain?: boolean): boolean {
  const max = (genre && VITESSE_MAX_PAR_GENRE[genre]) || (urbain ? VITESSE_MAX_URBAIN : VITESSE_MAX_TRAIN);
  return Number.isFinite(v) && v > 0 && v <= max;
}

/**
 * Vitesse moyenne entre deux arrêts : longueur de la voie ÷ temps de trajet.
 * Les arrêts eux-mêmes ne comptent pas (le tronçon va d'un départ à l'arrivée suivante).
 * Renvoie null si le résultat n'est pas crédible pour le genre donné.
 */
export function vitesseMoyenne(trace: [number, number][], depart: number, arrivee: number, genre?: string, urbain?: boolean): number | null {
  const heures = (arrivee - depart) / 3_600_000;
  if (!(heures > 0) || trace.length < 2) return null;
  const v = Math.round(longueurTrace(trace) / heures);
  return vitessePlausible(v, genre, urbain) ? v : null;
}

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

/** Transports urbains (filtre « Bus, tram, métro », jamais dans les alertes). */
const GENRES_URBAINS: Record<string, string> = {
  BUS: "Bus",
  COACH: "Car",
  TRAM: "Tram",
  SUBWAY: "Métro",
  METRO: "Métro",
  FUNICULAR: "Funiculaire",
  AERIAL_LIFT: "Téléphérique",
  CABLE_CAR: "Téléphérique",
  FERRY: "Navette fluviale",
};

/**
 * Train de proximité : train de banlieue, ou ligne au nom « S1 », « S 12 », « S52 », « S-Bahn… »
 * (S-Bahn allemandes, suisses, autrichiennes, Stadtbahn de Karlsruhe). Transitous classe beaucoup
 * de ces lignes en « Régional » : seul le nom les distingue des RE, RB, IC…
 */
export function estTrainLocal(nom: string, genre: string): boolean {
  return genre === "Train de banlieue" || /^S\s?\d{1,3}[A-Z]?(\s|$)|^S-?Bahn\b/i.test(nom.trim());
}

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
  routeColor?: string;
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
    const urbain = !!s.mode && !GENRES[s.mode] && !!GENRES_URBAINS[s.mode];
    const genre = s.mode ? (GENRES[s.mode] ?? GENRES_URBAINS[s.mode]) : undefined;
    const voyage = s.trips?.[0];
    if (!genre || !voyage?.tripId || !s.polyline) continue;
    const depart = Date.parse(s.departure ?? "");
    const arrivee = Date.parse(s.arrival ?? "");
    const prevu = Date.parse(s.scheduledDeparture ?? "");
    if (Number.isNaN(depart) || Number.isNaN(arrivee) || arrivee <= depart) continue;
    const trace = decoderTrace(s.polyline, precision);
    if (trace.length < 2) continue;
    const couleur = couleurLigne(s.routeColor);
    const nom = (voyage.displayName ?? voyage.routeShortName ?? "").trim() || "Train";
    segments.push({
      vitesseKmh: vitesseMoyenne(trace, depart, arrivee, genre, urbain),
      id: voyage.tripId,
      nom,
      genre,
      depuis: s.from?.name ?? "?",
      vers: s.to?.name ?? "?",
      depart,
      arrivee,
      retardMin: Number.isNaN(prevu) ? 0 : Math.max(0, Math.round((depart - prevu) / 60_000)),
      tempsReel: s.realTime === true,
      trace,
      ...(urbain ? { urbain: true } : estTrainLocal(nom, genre) ? { local: true } : {}),
      ...(couleur ? { couleur } : {}),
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
    trains.set(s.id, { ...reste, ...position, vitesseKmh: s.vitesseKmh !== undefined ? s.vitesseKmh : vitesseMoyenne(trace, s.depart, s.arrivee, s.genre, s.urbain) });
  }
  return [...trains.values()];
}

/** Un arrêt du train, avec son heure (retard compris) et sa voie. */
export type ArretTrain = {
  nom: string;
  /** Heure de passage (arrivée, ou départ pour le premier arrêt), en ms. */
  heure: number | null;
  retardMin: number;
  voie: string | null;
  supprime: boolean;
  /** Position de la gare (pour la dessiner sur la carte), si connue. */
  longitude: number | null;
  latitude: number | null;
};

/** Les détails d'un train (via /api/v6/trip de Transitous). */
export type DetailsTrain = {
  operateur: string | null;
  ligne: string | null;
  direction: string | null;
  origine: string | null;
  terminus: string | null;
  supprime: boolean;
  velos: boolean | null;
  arrets: ArretTrain[];
  alertes: string[];
  /** Le tracé complet du voyage, de l'origine au terminus : [longitude, latitude]. */
  trace: [number, number][];
};

type PlaceBrute = {
  name?: string; arrival?: string; departure?: string;
  scheduledArrival?: string; scheduledDeparture?: string;
  track?: string; scheduledTrack?: string; cancelled?: boolean;
  lat?: number; lon?: number;
};

function arret(p: PlaceBrute | undefined, premier: boolean): ArretTrain | null {
  if (!p?.name) return null;
  const reel = Date.parse((premier ? p.departure : p.arrival) ?? p.departure ?? "");
  const prevu = Date.parse((premier ? p.scheduledDeparture : p.scheduledArrival) ?? p.scheduledDeparture ?? "");
  return {
    nom: p.name,
    heure: Number.isNaN(reel) ? null : reel,
    retardMin: Number.isNaN(reel) || Number.isNaN(prevu) ? 0 : Math.max(0, Math.round((reel - prevu) / 60_000)),
    voie: p.track ?? p.scheduledTrack ?? null,
    supprime: p.cancelled === true,
    longitude: typeof p.lon === "number" ? p.lon : null,
    latitude: typeof p.lat === "number" ? p.lat : null,
  };
}

/** Pas plus de points que ça dans un tracé envoyé au téléphone. */
const POINTS_MAX = 1500;

/** Garde un point sur N pour ne pas dépasser POINTS_MAX (en gardant le dernier). */
export function alleger(trace: [number, number][], max = POINTS_MAX): [number, number][] {
  if (trace.length <= max) return trace;
  const pas = Math.ceil(trace.length / max);
  const garde = trace.filter((_, i) => i % pas === 0);
  if (garde.at(-1) !== trace.at(-1)) garde.push(trace.at(-1)!);
  return garde;
}

/**
 * Coupe le tracé à la position actuelle du train :
 * `fait` = de l'origine jusqu'au train, `avenir` = du train jusqu'au terminus.
 */
export function couperTrace(
  trace: [number, number][],
  ici: { longitude: number; latitude: number },
): { fait: [number, number][]; avenir: [number, number][] } {
  const pos: [number, number] = [ici.longitude, ici.latitude];
  if (trace.length === 0) return { fait: [], avenir: [] };
  // Le point du tracé le plus proche du train.
  let meilleur = 0;
  let ecart = Infinity;
  trace.forEach((p, i) => {
    const d = distanceKm({ longitude: p[0], latitude: p[1] }, ici);
    if (d < ecart) { ecart = d; meilleur = i; }
  });
  return { fait: [...trace.slice(0, meilleur + 1), pos], avenir: [pos, ...trace.slice(meilleur + 1)] };
}

/** Convertit la réponse de /api/v6/trip (un "itinéraire" d'une seule étape). */
export function convertirDetailsTrain(reponse: unknown): DetailsTrain | null {
  const legs = (reponse as { legs?: unknown[] } | null)?.legs;
  if (!Array.isArray(legs) || legs.length === 0) return null;
  const etapes = legs as {
    agencyName?: string; routeLongName?: string; routeShortName?: string; headsign?: string;
    tripFrom?: { name?: string }; tripTo?: { name?: string }; cancelled?: boolean; bikesAllowed?: boolean;
    from?: PlaceBrute; to?: PlaceBrute; intermediateStops?: PlaceBrute[];
    alerts?: { headerText?: string }[];
    legGeometry?: { points?: string; precision?: number };
  }[];
  const premiere = etapes[0];
  const arrets: ArretTrain[] = [];
  etapes.forEach((e, i) => {
    if (i === 0) { const a = arret(e.from, true); if (a) arrets.push(a); }
    for (const s of e.intermediateStops ?? []) { const a = arret(s, false); if (a) arrets.push(a); }
    const a = arret(e.to, false); if (a) arrets.push(a);
  });
  // Le tracé de chaque étape, bout à bout (ligne encodée façon Google).
  const trace = alleger(etapes.flatMap((e) =>
    typeof e.legGeometry?.points === "string" ? decoderTrace(e.legGeometry.points, e.legGeometry.precision ?? 5) : [],
  ));
  const alertes = [...new Set(etapes.flatMap((e) => (e.alerts ?? []).map((x) => x.headerText?.trim() ?? "").filter(Boolean)))];
  return {
    operateur: premiere.agencyName?.trim() || null,
    ligne: premiere.routeLongName?.trim() || premiere.routeShortName?.trim() || null,
    direction: premiere.headsign?.trim() || null,
    origine: premiere.tripFrom?.name ?? arrets[0]?.nom ?? null,
    terminus: premiere.tripTo?.name ?? arrets.at(-1)?.nom ?? null,
    supprime: etapes.some((e) => e.cancelled === true),
    velos: typeof premiere.bikesAllowed === "boolean" ? premiere.bikesAllowed : null,
    arrets,
    alertes: alertes.slice(0, 5),
    trace,
  };
}

/**
 * Ne garde d'un tronçon que la partie parcourue entre `debut` et `fin` (ms), avec ses heures.
 * Un TGV sans arrêt sur 300 km envoyait tout son tracé, alors que la carte n'a besoin que des
 * quelques kilomètres faits dans les 3 minutes demandées : en vue France entière, la réponse
 * pesait 5 Mo. La position calculée par `pointSurTrace` reste la même (temps ∝ distance).
 */
export function couperAuCreneau(s: SegmentTrain, debut: number, fin: number): SegmentTrain {
  const duree = s.arrivee - s.depart;
  if (duree <= 0 || s.trace.length < 2 || (s.depart >= debut && s.arrivee <= fin)) return s;
  const f0 = Math.max(0, (debut - s.depart) / duree), f1 = Math.min(1, (fin - s.depart) / duree);
  if (f1 <= f0) return s;
  const pt = (p: [number, number]) => ({ longitude: p[0], latitude: p[1] });
  const longueurs = s.trace.slice(1).map((p, i) => distanceKm(pt(s.trace[i]), pt(p)));
  const total = longueurs.reduce((a, b) => a + b, 0);
  if (total === 0) return s;
  const arrondi = (n: number) => Math.round(n * 1e5) / 1e5;
  const point = (d: number): [number, number] => {
    let reste = d;
    for (let i = 0; i < longueurs.length; i++) {
      if (reste <= longueurs[i] || i === longueurs.length - 1) {
        const t = longueurs[i] > 0 ? Math.min(1, reste / longueurs[i]) : 0;
        const [a, b] = [s.trace[i], s.trace[i + 1]];
        return [arrondi(a[0] + (b[0] - a[0]) * t), arrondi(a[1] + (b[1] - a[1]) * t)];
      }
      reste -= longueurs[i];
    }
    return s.trace.at(-1)!;
  };
  const d0 = f0 * total, d1 = f1 * total;
  const trace: [number, number][] = [point(d0)];
  let cumul = 0;
  for (let i = 0; i < longueurs.length; i++) {
    cumul += longueurs[i];
    if (cumul > d0 && cumul < d1) trace.push(s.trace[i + 1]);
  }
  trace.push(point(d1));
  return { ...s, trace, depart: Math.round(s.depart + f0 * duree), arrivee: Math.round(s.depart + f1 * duree) };
}
