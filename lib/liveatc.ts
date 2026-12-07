// Radio de la tour de contrôle : Vigie donne seulement un LIEN vers LiveATC.net
// (pas de rediffusion ni de relais du son : ce n'est pas permis par LiveATC).
//
// Vigie n'ouvre le lien que si LiveATC a vraiment un flux pour l'aéroport :
// - en France (et outre-mer), la loi interdit de diffuser publiquement les échanges
//   radio du contrôle aérien : LiveATC n'y a aucun flux, on ne cherche même pas ;
// - ailleurs, le serveur de Vigie regarde la page de recherche de LiveATC
//   (route /api/liveatc, résultat gardé 24 h) ;
// - sinon, on propose les aéroports couverts les plus proches.
import { distanceKm } from "./distance.ts";
import type { Aeroport } from "./lieux.ts";

/** La page de recherche officielle de LiveATC pour un aéroport (code OACI, ex. LFPG). */
export function adresseLiveAtc(icao: string): string {
  return `https://www.liveatc.net/search/?icao=${encodeURIComponent(icao.trim().toUpperCase())}`;
}

/** France métropolitaine et outre-mer (codes pays ISO d'OurAirports). */
const PAYS_DIFFUSION_INTERDITE = new Set(["FR", "GP", "MQ", "GF", "RE", "YT", "PM", "BL", "MF", "PF", "NC", "WF"]);

/** Pourquoi l'écoute est impossible par principe dans ce pays (ou null si elle est possible). */
export function raisonInterdiction(pays: string): string | null {
  return PAYS_DIFFUSION_INTERDITE.has(pays.toUpperCase())
    ? "Écoute non disponible : en France, la loi interdit de diffuser publiquement les échanges radio du contrôle aérien. LiveATC n'a donc aucun flux pour les aéroports français."
    : null;
}

/** Un code OACI « officiel » : 4 lettres (pas les identifiants locaux comme 07FA). */
export function codeOaciValide(icao: string): boolean {
  return /^[A-Z]{4}$/.test(icao);
}

/**
 * Lit la page de recherche LiveATC : true si un flux existe, false si LiveATC
 * répond « not currently covered », null si la page n'est pas comprise.
 */
export function lirePageLiveAtc(html: string): boolean | null {
  if (/not currently covered/i.test(html)) return false;
  // Chaque flux a un lien d'écoute « listen.php?mount=… » (ou hlisten.php).
  if (/listen\.php\?mount=/i.test(html)) return true;
  return null;
}

/**
 * Les aéroports à tester pour « les plus proches couverts » : grands et moyens,
 * avec un vrai code OACI, hors pays où la diffusion est interdite, du plus proche
 * au plus loin (2 000 km au plus).
 */
export function candidatsProches(centre: Aeroport, aeroports: Aeroport[], nombre = 10, rayonKm = 2000): { aeroport: Aeroport; distance: number }[] {
  return aeroports
    .filter((a) => a.id !== centre.id && a.taille !== "P" && codeOaciValide(a.id) && !raisonInterdiction(a.pays))
    .map((a) => ({ aeroport: a, distance: distanceKm(centre, a) }))
    .filter((c) => c.distance <= rayonKm)
    // Les grands aéroports d'abord à distance proche : LiveATC les couvre plus souvent.
    .sort((x, y) => (x.distance * (x.aeroport.taille === "G" ? 1 : 1.5)) - (y.distance * (y.aeroport.taille === "G" ? 1 : 1.5)))
    .slice(0, nombre);
}
