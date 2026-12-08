// Fiches d'exemple pour le mode démo (sans réseau) : /api/fiche.
import type { FicheStats } from "./fiche-stats.ts";
import { SUJETS_WIKI } from "./fiche-stats.ts";
import { NOMS_COMPAGNIES, NOMS_TYPES_AVION } from "./filtres.ts";

export function ficheExemple(genre: FicheStats["genre"], code: string): FicheStats {
  const nom = genre === "sujet" ? SUJETS_WIKI[code]?.nom ?? code : genre === "modele" ? NOMS_TYPES_AVION[code] ?? code : NOMS_COMPAGNIES[code] ?? code;
  return {
    genre, code, nom,
    ...(genre === "compagnie" ? { pays: "France", iata: code.slice(0, 2), indicatifRadio: "EXEMPLE" } : {}),
    wiki: {
      titre: nom,
      extrait: `${nom} : texte d'exemple (mode démo). En ligne, ce paragraphe vient de l'article Wikipédia.`,
      photo: "/icone-192.png",
      lien: `https://fr.wikipedia.org/wiki/${encodeURIComponent(nom.replace(/ /g, "_"))}`,
    },
  };
}
