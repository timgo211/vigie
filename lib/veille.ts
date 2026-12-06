// La "veille" : les alertes qui marchent même quand l'appli est fermée.
//
// Appli fermée, le téléphone ne donne pas sa position. On surveille donc un
// lieu FIXE choisi par l'utilisateur (sa maison, par exemple). Toutes les
// minutes, le serveur regarde ce qui est dans le rayon de ce lieu et envoie
// une notification pour ce qui vient d'y entrer.
//
// Ce fichier ne contient que la logique (testable sans réseau ni base).

import type { Avion } from "./avions.ts";
import type { Bateau } from "./bateaux.ts";
import type { Train } from "./trains-monde.ts";
import { autourDe } from "./distance.ts";
import { volSpecial } from "./vols-speciaux.ts";
import { cercleDeZone, dansZone, lireZone, type Zone } from "./zone.ts";
import { lireChoixPassages, type ChoixPassages } from "./choix-passages.ts";
import { dansHeureCalme, lireCalme, type HeureCalme } from "./calme.ts";
import { filtresActifs, filtrerAvions, filtrerBateaux, filtrerTrains, lireFiltres, type FiltresDetail } from "./filtres.ts";
import { idTrain, messagesAlerte, type MessageAlerte, type Proximite } from "./alertes.ts";

/** Les rayons acceptés pour une veille, en kilomètres. */
export const RAYON_MAX_KM = 100;

/**
 * Au bout de ce temps sans être vu dans le rayon, un avion, un bateau ou un train est
 * "oublié" : s'il revient plus tard, il déclenchera une nouvelle alerte.
 */
export const OUBLI_MS = 30 * 60_000;

/** Les réglages d'une veille, tels que l'appli les envoie. */
export type ReglagesVeille = {
  latitude: number;
  longitude: number;
  rayonKm: number;
  avions: boolean;
  bateaux: boolean;
  trains: boolean;
  favorisSeulement: boolean;
  /** Identifiants "a-<hex>", "b-<mmsi>" et "t-<code>". */
  favoris: string[];
  /** Pas d'alertes pendant cette plage horaire (null = jamais calme). */
  calme: HeureCalme | null;
  /** Les mêmes filtres détaillés que sur la carte. */
  filtres: FiltresDetail;
  /** Prévenir des passages de l'ISS, Hubble, Tiangong (vrai si au moins un objet choisi). */
  passages: boolean;
  /** Lesquels, et aussi les passages non visibles à l'œil nu ou pas. */
  choixPassages: ChoixPassages;
  /** Zone dessinée : on ne prévient que pour ce qui est dedans (null = le cercle). */
  zone: Zone | null;
  /** Filtres propres aux alertes (compagnie, type d'appareil…), en plus de ceux de la carte. */
  filtresAlertes: FiltresDetail | null;
  /** Ne prévenir que pour les vols spéciaux (et les favoris). */
  speciauxSeulement: boolean;
};

/**
 * Ce qui a déjà été vu dans le rayon : identifiant → dernière fois vu (ms).
 * `null` = la veille vient d'être créée et n'a encore rien regardé.
 */
export type DejaVus = Record<string, number> | null;

/** Vérifie et nettoie des réglages venus du navigateur (renvoie null si invalides). */
export function lireReglages(brut: unknown): ReglagesVeille | null {
  if (!brut || typeof brut !== "object") return null;
  const r = brut as Record<string, unknown>;
  const lat = Number(r.latitude);
  const lon = Number(r.longitude);
  const rayon = Number(r.rayonKm);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  if (!Number.isFinite(rayon) || rayon <= 0 || rayon > RAYON_MAX_KM) return null;
  const favoris = Array.isArray(r.favoris)
    ? r.favoris.filter((f): f is string => typeof f === "string" && /^[abt]-[0-9a-z]{1,12}$/.test(f)).slice(0, 200)
    : [];
  // Zone dessinée : le lieu et le rayon deviennent le cercle qui contient la zone.
  const zone = lireZone(r.zone);
  const cercle = zone ? cercleDeZone(zone) : { latitude: lat, longitude: lon, rayonKm: rayon };
  const filtresAlertes = r.filtresAlertes ? lireFiltres(r.filtresAlertes) : null;
  return {
    ...cercle,
    zone,
    filtresAlertes: filtresAlertes && filtresActifs(filtresAlertes) ? filtresAlertes : null,
    speciauxSeulement: r.speciauxSeulement === true,
    avions: r.avions !== false,
    bateaux: r.bateaux !== false,
    trains: r.trains !== false,
    favorisSeulement: r.favorisSeulement === true,
    favoris,
    calme: lireCalme(r.calme),
    filtres: lireFiltres(r.filtres),
    ...(() => {
      const choixPassages = lireChoixPassages(r.choixPassages, r.passages === true);
      return { choixPassages, passages: choixPassages.objets.length > 0 };
    })(),
  };
}

/** Vérifie une liste de déjà-vus venue de l'appli (null si absente ou invalide). */
export function lireVus(brut: unknown): DejaVus {
  if (!brut || typeof brut !== "object" || Array.isArray(brut)) return null;
  const vus: Record<string, number> = {};
  for (const [id, quand] of Object.entries(brut as Record<string, unknown>).slice(0, 2000)) {
    if (/^[abts]-[0-9a-z]{1,12}$/.test(id) && typeof quand === "number" && Number.isFinite(quand)) vus[id] = quand;
  }
  return vus;
}

/** Ce qui est dans le rayon du lieu surveillé, au format des alertes. */
export function prochesDuLieu(reglages: ReglagesVeille, avions: Avion[], bateaux: Bateau[], trains: Train[] = []): Proximite[] {
  const lieu = { latitude: reglages.latitude, longitude: reglages.longitude };
  // Filtres de la carte, puis ceux des alertes, puis la zone dessinée.
  const fa = reglages.filtresAlertes;
  const z = reglages.zone;
  const garder = <T extends { latitude: number; longitude: number }>(liste: T[]) => (z ? liste.filter((x) => dansZone(x.latitude, x.longitude, z)) : liste);
  const avionsF = garder(fa ? filtrerAvions(filtrerAvions(avions, reglages.filtres), fa) : filtrerAvions(avions, reglages.filtres));
  const bateauxF = garder(fa ? filtrerBateaux(filtrerBateaux(bateaux, reglages.filtres), fa) : filtrerBateaux(bateaux, reglages.filtres));
  const trainsF = garder(fa ? filtrerTrains(filtrerTrains(trains, reglages.filtres), fa) : filtrerTrains(trains, reglages.filtres));
  return [
    ...(reglages.avions ? autourDe(avionsF, lieu, reglages.rayonKm) : []).map((a): Proximite => ({
      id: `a-${a.hex}`, genre: "avion", libelle: a.indicatif || a.immatriculation || a.hex, distance: a.distance,
      ...(volSpecial(a) ? { special: `${volSpecial(a)!.emoji} ${volSpecial(a)!.nom}` } : {}),
    })),
    ...(reglages.bateaux ? autourDe(bateauxF, lieu, reglages.rayonKm) : []).map((b): Proximite => ({
      id: `b-${b.mmsi}`, genre: "bateau", libelle: b.nom ?? String(b.mmsi), distance: b.distance,
    })),
    ...(reglages.trains ? autourDe(trainsF, lieu, reglages.rayonKm) : []).map((t): Proximite => ({
      id: idTrain(t.id), genre: "train", libelle: t.nom, distance: t.distance,
    })),
  ];
}

/**
 * Un tour de veille : quels messages envoyer, et la nouvelle liste des déjà-vus.
 * Au tout premier tour, on note ce qui est là sans rien envoyer.
 */
export function tourDeVeille(
  reglages: ReglagesVeille,
  proches: Proximite[],
  dejaVus: DejaVus,
  maintenant: number,
): { messages: MessageAlerte[]; vus: Record<string, number> } {
  // On garde seulement ce qui a été vu récemment.
  const vus: Record<string, number> = {};
  for (const [id, quand] of Object.entries(dejaVus ?? {})) {
    if (maintenant - quand < OUBLI_MS) vus[id] = quand;
  }
  const nouveaux = proches.filter((p) => !(p.id in vus));
  for (const p of proches) vus[p.id] = maintenant;

  // Premier tour, ou heure calme : on note ce qui est là, sans prévenir.
  if (dejaVus === null || dansHeureCalme(reglages.calme, new Date(maintenant))) return { messages: [], vus };
  return { messages: messagesAlerte(nouveaux, new Set(reglages.favoris), reglages.favorisSeulement, reglages.speciauxSeulement), vus };
}
