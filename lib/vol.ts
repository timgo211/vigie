// Le "vol" d'un avion : d'où il vient, où il va, et le trajet déjà fait.
//
// Source gratuite : adsbdb.com (compagnie, aéroports de départ et d'arrivée
// d'après l'indicatif du vol, modèle exact, propriétaire, photo d'airport-data.com).
// Le trajet "fait" vient des positions reçues pendant qu'on regarde la carte.
//
// Le trajet "à venir" n'est PAS le vrai plan de vol (il n'est pas public
// gratuitement) : c'est la route la plus courte jusqu'à l'aéroport d'arrivée.

import { distanceKm, type Point } from "./distance.ts";

export type Aeroport = {
  iata: string | null;
  icao: string | null;
  nom: string;
  ville: string | null;
  pays: string | null;
  latitude: number;
  longitude: number;
};

export type InfosVol = {
  compagnie: string | null;
  depart: Aeroport | null;
  arrivee: Aeroport | null;
  modele: string | null;
  proprietaire: string | null;
  /** Pays du propriétaire enregistré. */
  paysProprietaire: string | null;
  photo: string | null;
  miniature: string | null;
  /** Nom du photographe (photos Planespotters : à afficher obligatoirement). */
  photographe?: string | null;
  /** D'où viennent la photo et la route, pour citer la source. */
  sourcePhoto?: "planespotters" | "airport-data" | null;
  sourceRoute?: "adsbdb" | "adsb.lol" | "hexdb" | null;
};

type AeroportBrut = {
  iata_code?: string; icao_code?: string; name?: string; municipality?: string;
  country_name?: string; latitude?: number; longitude?: number;
};

function lireAeroport(a: AeroportBrut | undefined): Aeroport | null {
  if (!a || typeof a.latitude !== "number" || typeof a.longitude !== "number" || !a.name) return null;
  return {
    iata: a.iata_code ?? null, icao: a.icao_code ?? null, nom: a.name,
    ville: a.municipality ?? null, pays: a.country_name ?? null,
    latitude: a.latitude, longitude: a.longitude,
  };
}

/**
 * Lit la réponse d'adsbdb (/v0/aircraft/<hex>?callsign=<indicatif>).
 * adsbdb répond "unknown ..." en texte quand il ne connaît pas : on renvoie des vides.
 */
export function convertirAdsbdb(reponse: unknown): InfosVol {
  const r = (reponse as { response?: Record<string, unknown> } | null)?.response;
  const appareil = (typeof r?.aircraft === "object" ? r.aircraft : null) as Record<string, string> | null;
  const route = (typeof r?.flightroute === "object" ? r.flightroute : null) as
    | { airline?: { name?: string }; origin?: AeroportBrut; destination?: AeroportBrut }
    | null;
  const modele = appareil ? [appareil.manufacturer, appareil.type].filter(Boolean).join(" ") || null : null;
  return {
    compagnie: route?.airline?.name ?? null,
    depart: lireAeroport(route?.origin),
    arrivee: lireAeroport(route?.destination),
    modele,
    proprietaire: appareil?.registered_owner ?? null,
    paysProprietaire: appareil?.registered_owner_country_name ?? null,
    photo: appareil?.url_photo ?? null,
    miniature: appareil?.url_photo_thumbnail ?? null,
  };
}

/** Les positions déjà vues de chaque avion, pour dessiner le trajet fait. */
export type Historique = Map<string, { points: [number, number][]; vu: number }>;

/** Pas plus de points par avion (à 5 s d'intervalle : environ 2 heures). */
export const POINTS_MAX = 1500;
/** Un avion pas revu depuis ce temps est oublié (sorti de la carte, atterri…). */
export const OUBLI_HISTORIQUE_MS = 15 * 60_000;

/**
 * Ajoute les positions reçues à l'historique (modifié sur place).
 * Le trajet "fait" que Vigie dessine commence donc au moment où l'avion
 * est apparu sur la carte : le trajet complet depuis le décollage n'est
 * pas disponible gratuitement.
 */
export function ajouterPositions(
  historique: Historique,
  avions: { hex: string; latitude: number; longitude: number }[],
  maintenant: number,
): void {
  for (const a of avions) {
    const entree = historique.get(a.hex) ?? { points: [], vu: maintenant };
    const dernier = entree.points.at(-1);
    if (!dernier || dernier[0] !== a.longitude || dernier[1] !== a.latitude) {
      entree.points.push([a.longitude, a.latitude]);
      if (entree.points.length > POINTS_MAX) entree.points.shift();
    }
    entree.vu = maintenant;
    historique.set(a.hex, entree);
  }
  for (const [hex, entree] of historique) {
    if (maintenant - entree.vu > OUBLI_HISTORIQUE_MS) historique.delete(hex);
  }
}

const enRad = (d: number) => (d * Math.PI) / 180;
const enDeg = (r: number) => (r * 180) / Math.PI;

/**
 * La route la plus courte sur la Terre ("orthodromie") entre deux points,
 * découpée en `n` segments, en [longitude, latitude]. C'est la forme courbe
 * que suivent à peu près les avions sur une carte.
 */
export function orthodromie(a: Point, b: Point, n = 64): [number, number][] {
  const φ1 = enRad(a.latitude), λ1 = enRad(a.longitude);
  const φ2 = enRad(b.latitude), λ2 = enRad(b.longitude);
  const d = 2 * Math.asin(Math.sqrt(
    Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin((λ2 - λ1) / 2) ** 2,
  ));
  if (d < 1e-9) return [[a.longitude, a.latitude], [b.longitude, b.latitude]];
  const points: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const A = Math.sin((1 - f) * d) / Math.sin(d);
    const B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2);
    const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2);
    const z = A * Math.sin(φ1) + B * Math.sin(φ2);
    points.push([enDeg(Math.atan2(y, x)), enDeg(Math.atan2(z, Math.sqrt(x * x + y * y)))]);
  }
  // Évite un trait qui traverse toute la carte en passant la ligne de changement de date.
  for (let i = 1; i < points.length; i++) {
    while (points[i][0] - points[i - 1][0] > 180) points[i][0] -= 360;
    while (points[i][0] - points[i - 1][0] < -180) points[i][0] += 360;
  }
  return points;
}

/** Temps restant estimé (en minutes) : distance restante / vitesse sol. */
export function minutesRestantes(distanceKm: number, vitesseNoeuds: number | null): number | null {
  if (!vitesseNoeuds || vitesseNoeuds < 50) return null;
  return Math.round((distanceKm / (vitesseNoeuds * 1.852)) * 60);
}

/** Cap initial (degrés, 0 = nord) pour aller de a vers b. */
export function capVers(a: Point, b: Point): number {
  const φ1 = enRad(a.latitude), φ2 = enRad(b.latitude);
  const Δλ = enRad(b.longitude - a.longitude);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/**
 * La route annoncée (départ → arrivée) colle-t-elle avec ce que fait l'avion ?
 * La base d'indicatifs se trompe parfois (vol retour, ancienne route…).
 * Douteuse si l'avion, encore loin de l'arrivée, vole à l'opposé de celle-ci,
 * ou s'il est très loin du chemin direct entre départ et arrivée.
 */
export function routeCoherente(
  avion: Point & { cap: number | null },
  depart: Point | null | undefined,
  arrivee: Point | null | undefined,
  /** Positions vues dans l'appli ([longitude, latitude], de la plus ancienne à la plus récente). */
  trace?: [number, number][],
): boolean {
  if (!arrivee) return true;
  const resteKm = distanceKm(avion, arrivee);
  // Près de l'arrivée, l'avion tourne pour s'aligner : on ne juge pas.
  if (resteKm > 80 && avion.cap !== null) {
    const ecart = Math.abs(((capVers(avion, arrivee) - avion.cap + 540) % 360) - 180);
    if (ecart > 90) return false;
  }
  if (depart) {
    const total = distanceKm(depart, arrivee);
    // Détour : départ → avion → arrivée bien plus long que départ → arrivée.
    if (distanceKm(depart, avion) + resteKm > total * 1.35 + 150) return false;
  }
  // Ce que l'avion a vraiment fait ces 10 dernières minutes (si on l'a vu bouger d'au moins 15 km).
  const recent = trace && trace.length > 0 ? trace.slice(-POINTS_10_MIN) : [];
  if (recent.length > 0) {
    const premier = { longitude: recent[0][0], latitude: recent[0][1] };
    const parcouru = distanceKm(premier, avion);
    if (parcouru >= 15) {
      // Il devrait se rapprocher de l'arrivée (au moins 30 % du chemin fait)…
      if (resteKm > 80 && distanceKm(premier, arrivee) - resteKm < parcouru * 0.3) return false;
      // … et ne pas revenir vers son aéroport de départ.
      if (depart && distanceKm(depart, avion) > 80 && distanceKm(premier, depart) - distanceKm(avion, depart) > parcouru * 0.5) return false;
    }
  }
  return true;
}

/** Environ 10 minutes de positions (une toutes les 5 s). */
const POINTS_10_MIN = 120;
