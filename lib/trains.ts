// Trains SNCF : gares, prochains départs avec retards, et alertes.
//
// Sources (ouvertes, sans clé, licence ODbL, voir data.gouv.fr « Horaires SNCF ») :
//  - GTFS « statique » : un fichier zip avec la liste des gares (stops.txt) ;
//  - GTFS-RT « Trip Updates » : les trains des 60 prochaines minutes, avec
//    leurs horaires à chaque arrêt et leurs retards, mis à jour toutes les 2 minutes ;
//  - GTFS-RT « Service Alerts » : les perturbations annoncées.
//
// Dans ces données, chaque gare a un code UIC à 8 chiffres (ex. 87391003 pour
// Paris Montparnasse). On s'en sert pour relier les gares aux trains.

import { unzipSync, strFromU8 } from "fflate";
import realtime from "gtfs-realtime-bindings";
import type { Zone } from "./bateaux.ts";

const { FeedMessage } = realtime.transit_realtime;

/** Une gare. */
export type Gare = { uic: string; nom: string; latitude: number; longitude: number };

/** Un départ de train depuis une gare. */
export type Depart = {
  /** Numéro du train si on le connaît (ex. "8601"). */
  numero: string | null;
  /** Catégorie lisible : TGV INOUI, TER, Intercités… */
  categorie: string | null;
  /** Gare terminus connue (dernier arrêt annoncé). */
  destination: string | null;
  /** Heure de départ prévue (millisecondes depuis 1970). */
  heurePrevue: number;
  /** Retard en minutes (0 = à l'heure). */
  retardMin: number;
  supprime: boolean;
};

/** Une alerte de service (perturbation). */
export type Alerte = { titre: string; description: string | null };

/** Extrait le code UIC (8 chiffres à la fin) d'un identifiant d'arrêt SNCF. */
export function codeUIC(stopId: string | null | undefined): string | null {
  return stopId?.match(/(\d{8})$/)?.[1] ?? null;
}

/** Catégorie d'un arrêt routier (car TER, autocar, bus de substitution…), pas ferroviaire. */
export function estRoutier(cat: string): boolean {
  return /^(car|autocar|bus)\b/i.test(cat.trim());
}

/** Extrait la catégorie d'un identifiant d'arrêt, ex. "StopPoint:OCETGV INOUI-87391003" → "TGV INOUI". */
export function categorie(stopId: string | null | undefined): string | null {
  const brut = stopId?.match(/StopPoint:OCE(.+)-\d{8}$/)?.[1];
  if (!brut) return null;
  return brut.replace(/^Train /, "").replace(/^INTERCITES/i, "Intercités").trim() || null;
}

/** Extrait un numéro de train d'un identifiant de trajet, ex. "OCESN8601F..." → "8601". */
export function numeroTrain(tripId: string | null | undefined): string | null {
  return tripId?.match(/OCESN(\d+)/)?.[1] ?? null;
}

/** Lit un fichier CSV simple (avec guillemets possibles) en liste d'objets. */
export function lireCSV(texte: string): Record<string, string>[] {
  const lignes: string[][] = [];
  let ligne: string[] = [];
  let champ = "";
  let entreGuillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (entreGuillemets) {
      if (c === '"' && texte[i + 1] === '"') { champ += '"'; i++; }
      else if (c === '"') entreGuillemets = false;
      else champ += c;
    } else if (c === '"') entreGuillemets = true;
    else if (c === ",") { ligne.push(champ); champ = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texte[i + 1] === "\n") i++;
      ligne.push(champ); champ = "";
      if (ligne.length > 1 || ligne[0] !== "") lignes.push(ligne);
      ligne = [];
    } else champ += c;
  }
  if (champ !== "" || ligne.length) { ligne.push(champ); lignes.push(ligne); }
  const [entete, ...reste] = lignes;
  if (!entete) return [];
  const noms = entete.map((n) => n.replace(/^﻿/, "").trim());
  return reste.map((l) => Object.fromEntries(noms.map((n, i) => [n, l[i] ?? ""])));
}

/**
 * Lit la liste des gares dans le zip GTFS : on garde les "zones d'arrêt"
 * (location_type = 1), une par gare, rangées par code UIC.
 */
export function lireGares(zip: Uint8Array): Map<string, Gare> {
  const fichiers = unzipSync(zip, { filter: (f) => f.name === "stops.txt" });
  const stops = fichiers["stops.txt"];
  if (!stops) throw new Error("stops.txt introuvable dans le GTFS");
  const gares = new Map<string, Gare>();
  // Le GTFS SNCF contient aussi les arrêts des cars TER (« Halte Routière », « Gare Routière »…) :
  // on note, pour chaque code, s'il a au moins un point d'arrêt de train, et s'il a un point de car.
  const avecTrain = new Set<string>();
  const avecCar = new Set<string>();
  for (const s of lireCSV(strFromU8(stops))) {
    const uic = codeUIC(s.stop_id);
    const latitude = Number(s.stop_lat);
    const longitude = Number(s.stop_lon);
    if (!uic || !Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
    const cat = categorie(s.stop_id);
    if (cat) (estRoutier(cat) ? avecCar : avecTrain).add(uic);
    // On préfère la zone d'arrêt (location_type 1) ; sinon le premier point trouvé.
    if (s.location_type === "1" || !gares.has(uic)) {
      gares.set(uic, { uic, nom: s.stop_name.trim(), latitude, longitude });
    }
  }
  // Arrêt desservi seulement par des cars : ce n'est pas une gare.
  for (const uic of avecCar) if (!avecTrain.has(uic)) gares.delete(uic);
  return gares;
}

/** Les gares d'une zone de la carte (au plus `max`). */
export function garesDansZone(gares: Iterable<Gare>, zone: Zone, max = 400): Gare[] {
  const resultat: Gare[] = [];
  for (const g of gares) {
    if (g.latitude < zone.latMin || g.latitude > zone.latMax) continue;
    if (g.longitude < zone.lonMin || g.longitude > zone.lonMax) continue;
    resultat.push(g);
    if (resultat.length >= max) break;
  }
  return resultat;
}

/** Décode un flux GTFS-RT (format binaire "protobuf"). */
export function lireFluxTempsReel(donnees: Uint8Array) {
  return FeedMessage.decode(donnees);
}

type Flux = ReturnType<typeof lireFluxTempsReel>;

/** Convertit un horodatage protobuf (nombre ou "Long") en millisecondes. */
function enMs(valeur: unknown): number | null {
  if (valeur === null || valeur === undefined) return null;
  const n = typeof valeur === "number" ? valeur : Number(valeur);
  return Number.isFinite(n) && n > 0 ? n * 1000 : null;
}

/**
 * Les prochains départs d'une gare, d'après le flux Trip Updates.
 * On garde les départs de `maintenant - 2 min` à `maintenant + 60 min`.
 */
export function departsDeLaGare(
  flux: Flux,
  uic: string,
  gares: Map<string, Gare>,
  maintenant = Date.now(),
): Depart[] {
  const departs: Depart[] = [];
  for (const entite of flux.entity) {
    const maj = entite.tripUpdate;
    if (!maj) continue;
    const arrets = maj.stopTimeUpdate ?? [];
    const trajetSupprime = maj.trip?.scheduleRelationship === 3; // CANCELED
    const index = arrets.findIndex((a) => codeUIC(a.stopId) === uic);
    // Pas d'arrêt dans cette gare, ou c'est le terminus (pas de départ).
    if (index === -1 || index === arrets.length - 1) continue;
    const arret = arrets[index];

    const evenement = arret.departure ?? arret.arrival;
    const heureReelle = enMs(evenement?.time);
    const retardSec = Number(evenement?.delay ?? 0) || 0;
    if (heureReelle === null) continue;
    const heurePrevue = heureReelle - retardSec * 1000;
    if (heureReelle < maintenant - 2 * 60_000 || heurePrevue > maintenant + 60 * 60_000) continue;

    const terminus = codeUIC(arrets[arrets.length - 1].stopId);
    departs.push({
      numero: numeroTrain(maj.trip?.tripId),
      categorie: categorie(arret.stopId),
      destination: terminus ? (gares.get(terminus)?.nom ?? null) : null,
      heurePrevue,
      retardMin: Math.max(0, Math.round(retardSec / 60)),
      supprime: trajetSupprime || arret.scheduleRelationship === 1, // SKIPPED
    });
  }
  return departs.sort((a, b) => a.heurePrevue - b.heurePrevue);
}

/** Le texte français (ou à défaut le premier) d'un texte traduit GTFS-RT. */
function texteFr(t: { translation?: { text?: string | null; language?: string | null }[] | null } | null | undefined) {
  const traductions = t?.translation ?? [];
  const fr = traductions.find((x) => x.language?.toLowerCase().startsWith("fr")) ?? traductions[0];
  return fr?.text?.trim() || null;
}

/**
 * Les alertes qui concernent une gare : celles qui la citent directement,
 * ou qui concernent un train qui y passe.
 */
export function alertesDeLaGare(alertes: Flux, trajets: Flux, uic: string): Alerte[] {
  // Les trajets qui passent par cette gare.
  const trajetsDeLaGare = new Set<string>();
  for (const e of trajets.entity) {
    const id = e.tripUpdate?.trip?.tripId;
    if (id && e.tripUpdate?.stopTimeUpdate?.some((a) => codeUIC(a.stopId) === uic)) trajetsDeLaGare.add(id);
  }

  const resultat: Alerte[] = [];
  const dejaVus = new Set<string>();
  for (const e of alertes.entity) {
    const a = e.alert;
    if (!a) continue;
    const concerne = (a.informedEntity ?? []).some(
      (c) => codeUIC(c.stopId) === uic || (c.trip?.tripId && trajetsDeLaGare.has(c.trip.tripId)),
    );
    if (!concerne) continue;
    const titre = texteFr(a.headerText) ?? texteFr(a.descriptionText);
    if (!titre || dejaVus.has(titre)) continue;
    dejaVus.add(titre);
    const description = texteFr(a.descriptionText);
    resultat.push({ titre, description: description !== titre ? description : null });
  }
  return resultat;
}
