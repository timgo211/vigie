// Replay des dernières 24 heures autour du lieu de veille.
// À chaque tour de veille (toutes les 5 minutes), le serveur garde une photo
// compacte de ce qui était autour du lieu : avions, bateaux, trains. L'appli
// peut ensuite rejouer la journée. Aucune source n'offre l'historique gratuit
// d'une zone : c'est donc Vigie qui l'enregistre, seulement pour les lieux surveillés.
// Ce fichier ne contient que la logique (testable sans réseau ni base).
import type { Avion } from "./avions.ts";
import type { Bateau } from "./bateaux.ts";
import type { Train } from "./trains-monde.ts";
import { distanceKm, type Point } from "./distance.ts";

/** Une photo de la zone : [id, lat, lon, cap, libellé] (+ altitude en pieds pour les avions). */
export type Instantane = {
  t: number;
  a: [string, number, number, number | null, string, number | null][];
  b: [number, number, number, number | null, string][];
  tr: [string, number, number, number | null, string][];
};

export const DUREE_REPLAY_H = 24;

const arrondi = (x: number) => Math.round(x * 10_000) / 10_000;

/** Le lieu, arrondi à ~1 km : la même veille retombe toujours sur la même clé. */
export function lieuReplay(p: Point): string {
  return `${p.latitude.toFixed(2)},${p.longitude.toFixed(2)}`;
}

/** Une clé de stockage par lieu et par heure. */
export function cleHeure(lieu: string, t: number): string {
  return `${lieu}:${Math.floor(t / 3_600_000)}`;
}

export function instantane(t: number, centre: Point, rayonKm: number, avions: Avion[], bateaux: Bateau[], trains: Train[]): Instantane {
  const dedans = (x: Point) => distanceKm(centre, x) <= rayonKm * 1.5;
  return {
    t,
    a: avions.filter(dedans).slice(0, 300).map((x) => [
      x.hex, arrondi(x.latitude), arrondi(x.longitude), x.cap === null ? null : Math.round(x.cap),
      x.indicatif || x.immatriculation || x.hex, x.altitude === "sol" ? 0 : x.altitude,
    ]),
    b: bateaux.filter(dedans).slice(0, 300).map((x) => [x.mmsi, arrondi(x.latitude), arrondi(x.longitude), x.cap === null ? null : Math.round(x.cap), x.nom ?? String(x.mmsi)]),
    tr: trains.filter(dedans).slice(0, 200).map((x) => [x.id, arrondi(x.latitude), arrondi(x.longitude), x.cap === null ? null : Math.round(x.cap), x.nom]),
  };
}

/** Ajoute une photo à la liste de l'heure (sans doublon si deux tours tombent la même minute). */
export function ajouter(liste: Instantane[] | null, photo: Instantane): Instantane[] {
  const sans = (liste ?? []).filter((x) => Math.abs(x.t - photo.t) > 60_000);
  return [...sans, photo].sort((x, y) => x.t - y.t);
}

/** Les clés des 24 dernières heures (plus l'heure en cours). */
export function clesJournee(lieu: string, maintenant: number): string[] {
  const h = Math.floor(maintenant / 3_600_000);
  return Array.from({ length: DUREE_REPLAY_H + 1 }, (_, i) => `${lieu}:${h - DUREE_REPLAY_H + i}`);
}
