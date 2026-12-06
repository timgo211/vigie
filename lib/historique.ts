// Historique des alertes reçues, gardé sur le téléphone (rien sur le serveur).
//
// Deux endroits les enregistrent :
// - la page (alertes appli ouverte, et appli Android) : dans localStorage ;
// - le service worker (alertes "push" reçues appli fermée) : il n'a pas accès
//   à localStorage, il range donc sa liste dans le cache du navigateur
//   (CACHE_HISTORIQUE, adresse ADRESSE_HISTORIQUE). La page lit les deux.

/** Une alerte reçue. */
export type EntreeHistorique = { titre: string; corps: string; date: number };

/** On garde les 50 dernières alertes. */
export const TAILLE_MAX = 50;
const CLE = "vigie-historique";
/** Mêmes noms que dans public/sw.js. */
const CACHE_HISTORIQUE = "vigie-historique";
const ADRESSE_HISTORIQUE = "/historique-push.json";

/** Assemble deux listes : plus récentes d'abord, sans doublons, TAILLE_MAX au plus. */
export function fusionner(a: EntreeHistorique[], b: EntreeHistorique[], max = TAILLE_MAX): EntreeHistorique[] {
  const vus = new Set<string>();
  return [...a, ...b]
    .filter((e) => e && typeof e.titre === "string" && typeof e.date === "number")
    .sort((x, y) => y.date - x.date)
    .filter((e) => {
      const cle = `${e.date}|${e.titre}|${e.corps}`;
      if (vus.has(cle)) return false;
      vus.add(cle);
      return true;
    })
    .slice(0, max);
}

function lireLocal(): EntreeHistorique[] {
  try {
    const liste = JSON.parse(localStorage.getItem(CLE) ?? "[]");
    return Array.isArray(liste) ? liste : [];
  } catch {
    return [];
  }
}

/** Note des alertes qui viennent d'être affichées. */
export function ajouterHistorique(messages: { titre: string; corps: string }[], maintenant = Date.now()): void {
  if (messages.length === 0) return;
  const nouvelles = messages.map((m) => ({ titre: m.titre, corps: m.corps, date: maintenant }));
  try {
    localStorage.setItem(CLE, JSON.stringify(fusionner(nouvelles, lireLocal())));
  } catch {
    // Pas de place ou stockage refusé : tant pis pour l'historique.
  }
}

/** Les alertes reçues, de la plus récente à la plus ancienne. */
export async function lireHistorique(): Promise<EntreeHistorique[]> {
  let push: EntreeHistorique[] = [];
  try {
    const reponse = await (await caches.open(CACHE_HISTORIQUE)).match(ADRESSE_HISTORIQUE);
    if (reponse) push = await reponse.json();
  } catch {
    // Pas de cache (navigateur ancien, appli Android) : seulement la liste locale.
  }
  return fusionner(lireLocal(), Array.isArray(push) ? push : []);
}

/** Vide l'historique. */
export async function effacerHistorique(): Promise<void> {
  try { localStorage.removeItem(CLE); } catch { /* rien */ }
  try { await caches.delete(CACHE_HISTORIQUE); } catch { /* rien */ }
}
