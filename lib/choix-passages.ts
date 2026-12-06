// Le choix des alertes de passage (ISS, Hubble, Tiangong). Fichier léger, sans
// calcul d'orbite : il sert aussi aux réglages de la veille.
import type { Passage } from "./passages.ts";

/** Satellites suivis pour les alertes de passage. */
export const SATELLITES_PASSAGES = new Set([25544, 48274, 20580]); // ISS, Tiangong, Hubble

/** Les objets qu'on peut choisir pour les alertes, dans l'ordre d'affichage. */
export const OBJETS_PASSAGES = [
  { id: 25544, nom: "ISS" },
  { id: 20580, nom: "Hubble" },
  { id: 48274, nom: "Tiangong (station chinoise)" },
] as const;

/**
 * Ce qu'on veut comme alertes de passage :
 * - objets : les satellites choisis (vide = pas d'alerte) ;
 * - tous : prévenir aussi des passages qui ne se voient pas à l'œil nu (de jour,
 *   ou satellite dans l'ombre), dès qu'ils montent assez haut au-dessus de moi.
 */
export type ChoixPassages = { objets: number[]; tous: boolean };
export const CHOIX_PASSAGES_VIDE: ChoixPassages = { objets: [], tous: false };
/** Hauteur minimale d'un passage « à proximité » non visible (degrés) : ISS à moins de ~800 km environ. */
export const HAUTEUR_PROCHE = 30;

/** Vérifie un choix venu du navigateur ou du stockage. `ancien` = ancienne case unique « passages ». */
export function lireChoixPassages(brut: unknown, ancien = false): ChoixPassages {
  if (brut && typeof brut === "object") {
    const r = brut as Record<string, unknown>;
    const objets = Array.isArray(r.objets) ? r.objets.filter((x): x is number => typeof x === "number" && SATELLITES_PASSAGES.has(x)) : [];
    return { objets: [...new Set(objets)], tous: r.tous === true };
  }
  return ancien ? { objets: [...SATELLITES_PASSAGES], tous: false } : { ...CHOIX_PASSAGES_VIDE };
}

/** Faut-il prévenir de ce passage ? */
export function passageAPrevenir(p: Passage, choix: ChoixPassages): boolean {
  return choix.objets.includes(p.id) && (p.visible || (choix.tous && p.hauteurMax >= HAUTEUR_PROCHE));
}

