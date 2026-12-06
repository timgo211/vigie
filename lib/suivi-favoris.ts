// Suivi des favoris où qu'ils soient : prévenir quand un avion favori
// décolle, ou quand un bateau favori quitte le quai (ou son mouillage).
// Ce fichier ne contient que la logique (testable sans réseau).
import type { MessageAlerte } from "./alertes.ts";

/** "sol"/"vol" pour un avion, "arret"/"route" pour un bateau. */
export type EtatFavori = "sol" | "vol" | "arret" | "route";
/** Dernier état connu de chaque favori ("a-<hex>" ou "b-<mmsi>"). */
export type EtatsFavoris = Record<string, EtatFavori>;
/** Ce qu'on voit maintenant d'un favori (null = pas visible en ce moment). */
export type VueFavori = { etat: EtatFavori; libelle: string } | null;

/** État d'un avion d'après les champs ADS-B (alt_baro = "ground" au sol). */
export function etatAvion(altBaro: unknown, vitesseSol: unknown): EtatFavori | null {
  if (altBaro === "ground") return "sol";
  if (typeof altBaro === "number") return altBaro < 300 && typeof vitesseSol === "number" && vitesseSol < 50 ? "sol" : "vol";
  return null;
}

/** État d'un bateau : à l'arrêt (moins de 1 nœud, au mouillage ou à quai) ou en route (2 nœuds et plus). */
export function etatBateau(vitesse: unknown, statutNav: unknown): EtatFavori | null {
  if (statutNav === 1 || statutNav === 5) return "arret";
  if (typeof vitesse !== "number") return null;
  if (vitesse < 1) return "arret";
  if (vitesse >= 2) return "route";
  return null; // Entre 1 et 2 nœuds : on attend d'être sûr.
}

/** Vérifie des états venus du téléphone. */
export function lireEtats(brut: unknown): EtatsFavoris {
  const etats: EtatsFavoris = {};
  if (!brut || typeof brut !== "object" || Array.isArray(brut)) return etats;
  for (const [id, e] of Object.entries(brut as Record<string, unknown>).slice(0, 50)) {
    if (/^[ab]-[0-9a-z]{1,12}$/.test(id) && (e === "sol" || e === "vol" || e === "arret" || e === "route")) etats[id] = e;
  }
  return etats;
}

/**
 * Compare avec le dernier état connu : messages à envoyer et nouveaux états.
 * Un favori invisible garde son dernier état (il peut réapparaître plus tard).
 */
export function comparerFavoris(
  avant: EtatsFavoris,
  vues: Record<string, VueFavori>,
): { messages: MessageAlerte[]; etats: EtatsFavoris } {
  const etats: EtatsFavoris = {};
  const messages: MessageAlerte[] = [];
  for (const [id, vue] of Object.entries(vues)) {
    const precedent = avant[id];
    if (!vue) { if (precedent) etats[id] = precedent; continue; }
    etats[id] = vue.etat;
    if (precedent === "sol" && vue.etat === "vol") {
      messages.push({ titre: `⭐ ${vue.libelle} a décollé`, corps: "Ton avion favori vient de décoller.", favori: true });
    } else if (precedent === "arret" && vue.etat === "route") {
      messages.push({ titre: `⭐ ${vue.libelle} est parti`, corps: "Ton bateau favori vient de quitter le quai ou son mouillage.", favori: true });
    }
  }
  return { messages, etats };
}
