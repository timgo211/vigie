// Vue cockpit fluide : entre deux mises à jour des données (toutes les 5 à 60 s), on calcule
// la position de l'engin à chaque image, et la caméra la suit en douceur.
// - Train à horaires (Transitous) : sa position se calcule à tout instant le long de son tracé.
// - Avion, bateau, bus suivi par GPS : on prolonge son mouvement (vitesse et cap connus).
// Ce fichier ne contient que les calculs (testés dans pilote.test.ts).

import { pointSurTrace } from "./trains-monde.ts";

const M_PAR_DEGRE = 111_320;

/** Ce qu'on sait de l'engin suivi. */
export type Suivi = {
  longitude: number;
  latitude: number;
  cap: number | null;
  /** Vitesse en m/s (null si inconnue : on ne prolonge pas). */
  vitesseMs: number | null;
  /** Quand cette position a été reçue (ms). */
  quand: number;
  /** Train à horaires : ses tronçons d'une gare à l'autre (tracé et heures), pour le placer à tout instant. */
  troncons?: Troncon[];
};

export type Troncon = { trace: [number, number][]; depart: number; arrivee: number };

export type Position = { longitude: number; latitude: number; cap: number | null };

/** On ne prolonge pas un mouvement plus longtemps que ça sans nouvelle position. */
export const PROLONGER_MAX_MS = 20_000;

/** Position de l'engin à l'instant `maintenant`. */
export function predire(s: Suivi, maintenant: number): Position {
  const troncons = (s.troncons ?? []).filter((t) => t.trace.length >= 2 && t.arrivee > t.depart);
  const enCours = troncons.find((t) => maintenant >= t.depart && maintenant <= t.arrivee);
  if (enCours) return pointSurTrace(enCours.trace, (maintenant - enCours.depart) / (enCours.arrivee - enCours.depart));
  // À l'arrêt en gare, entre deux tronçons : au bout du dernier tronçon parcouru.
  const fini = troncons.filter((t) => t.arrivee < maintenant).sort((a, b) => b.arrivee - a.arrivee)[0];
  if (fini && troncons.some((t) => t.depart > maintenant)) return pointSurTrace(fini.trace, 1);
  if (s.cap === null || !s.vitesseMs || s.vitesseMs <= 0) return { longitude: s.longitude, latitude: s.latitude, cap: s.cap };
  const d = s.vitesseMs * (Math.min(Math.max(0, maintenant - s.quand), PROLONGER_MAX_MS) / 1000);
  const a = (s.cap * Math.PI) / 180;
  return {
    longitude: s.longitude + (d * Math.sin(a)) / (M_PAR_DEGRE * Math.cos((s.latitude * Math.PI) / 180)),
    latitude: s.latitude + (d * Math.cos(a)) / M_PAR_DEGRE,
    cap: s.cap,
  };
}

/** État de la caméra lissée : position, altitude (m) et direction du regard. */
export type Camera = { longitude: number; latitude: number; altitude: number; cap: number };

/** Délais de lissage (secondes) : plus c'est court, plus la caméra colle à la cible. */
export type Douceur = { position: number; altitude: number; cap: number };

/** Train à horaires : la cible avance déjà en continu, on lisse peu. */
export const DOUCEUR_TRAIN: Douceur = { position: 0.25, altitude: 0.6, cap: 0.8 };
/** Positions reçues par paquets (avion, bateau, GPS) : on lisse plus, pour effacer les sauts. */
export const DOUCEUR_RECUE: Douceur = { position: 1.2, altitude: 1.5, cap: 1.2 };

/** Au-delà de cette distance (m), la caméra saute directement à la cible (pas de long glissé). */
export const SAUT_M = 3000;

/** Fraction du chemin à faire pendant `dt` secondes avec un délai de lissage `tau`. */
export function facteur(dt: number, tau: number): number {
  if (!(tau > 0)) return 1;
  return 1 - Math.exp(-Math.max(0, dt) / tau);
}

/** Écart signé du cap a vers le cap b (−180 à 180°). */
export function ecartSigne(a: number, b: number): number {
  return ((b - a + 540) % 360) - 180;
}

/**
 * Rapproche la caméra de la cible, en douceur. Première image ou cible très loin : directement.
 * `altitudeMin` : la caméra ne descend jamais sous cette altitude (elle monte tout de suite
 * quand le sol monte : sinon elle passerait un moment sous le relief).
 */
export function rapprocher(camera: Camera | null, cible: Camera, dt: number, douceur: Douceur, altitudeMin = -Infinity): Camera {
  if (!camera) return cible;
  const mLon = M_PAR_DEGRE * Math.cos((cible.latitude * Math.PI) / 180);
  const loin = Math.hypot((cible.longitude - camera.longitude) * mLon, (cible.latitude - camera.latitude) * M_PAR_DEGRE);
  if (loin > SAUT_M) return cible;
  const fp = facteur(dt, douceur.position), fa = facteur(dt, douceur.altitude), fc = facteur(dt, douceur.cap);
  return {
    longitude: camera.longitude + (cible.longitude - camera.longitude) * fp,
    latitude: camera.latitude + (cible.latitude - camera.latitude) * fp,
    altitude: Math.max(altitudeMin, camera.altitude + (cible.altitude - camera.altitude) * fa),
    cap: (camera.cap + ecartSigne(camera.cap, cible.cap) * fc + 360) % 360,
  };
}

/** Images par seconde de la vue cockpit : fluide en mode détaillé, plus sobre en économie de batterie. */
export function imagesCockpit(economie: boolean): number {
  return economie ? 30 : 60;
}
