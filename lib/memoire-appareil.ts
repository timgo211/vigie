// Petite mémoire sur l'appareil (localStorage) pour les réglages et les favoris.
// Rien n'est envoyé sur internet : tout reste dans le navigateur.

/** Lit une valeur enregistrée, ou renvoie `parDefaut` si absente ou illisible. */
export function lire<T>(cle: string, parDefaut: T): T {
  try {
    const texte = localStorage.getItem(cle);
    return texte === null ? parDefaut : (JSON.parse(texte) as T);
  } catch {
    return parDefaut;
  }
}

/** Enregistre une valeur (ignore les erreurs, ex. navigation privée pleine). */
export function ecrire(cle: string, valeur: unknown): void {
  try {
    localStorage.setItem(cle, JSON.stringify(valeur));
  } catch {
    // Pas grave : le réglage ne sera simplement pas retenu.
  }
}
