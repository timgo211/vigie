// Lecture des réponses de nos routes /api/… côté appli.
// Pendant un redéploiement ou un réveil du serveur (Render gratuit), l'hébergeur
// renvoie parfois une page HTML au lieu du JSON attendu. On ne montre jamais le
// message technique du navigateur (« Unexpected token '<' … ») : un texte clair à la place.

export const MESSAGE_SERVEUR_INDISPONIBLE = "Le serveur de Vigie redémarre : nouvel essai dans quelques secondes.";
export const MESSAGE_HORS_LIGNE = "Pas de connexion au serveur de Vigie pour l'instant.";

/** Lit une réponse JSON ; erreur claire si c'est du HTML ou si le serveur signale un problème. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function lireReponseJSON<T = any>(reponse: Response): Promise<T> {
  const texte = await reponse.text();
  let donnees: unknown;
  try {
    donnees = JSON.parse(texte);
  } catch {
    throw new Error(MESSAGE_SERVEUR_INDISPONIBLE);
  }
  if (!reponse.ok) {
    const erreur = (donnees as { erreur?: unknown } | null)?.erreur;
    throw new Error(typeof erreur === "string" && erreur ? erreur : "Erreur de chargement.");
  }
  return donnees as T;
}

/** fetch + lecture JSON, avec des messages d'erreur lisibles. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function chargerJSON<T = any>(adresse: string, options?: RequestInit): Promise<T> {
  let reponse: Response;
  try {
    reponse = await fetch(adresse, options);
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new Error(MESSAGE_HORS_LIGNE);
  }
  return lireReponseJSON<T>(reponse);
}
