// Alertes "autour de moi" : repérer ce qui vient d'entrer dans le rayon.
//
// À chaque rafraîchissement, on compare la liste de ce qui est dans le rayon
// avec la précédente. Ce qui n'y était pas = un "nouvel arrivant".
// On ne prévient qu'une fois par appareil et par session, pour ne pas
// recevoir dix notifications pour le même avion qui tourne en rond.

/** Un élément dans le rayon, réduit à ce dont l'alerte a besoin. */
export type Proximite = {
  /** Identifiant unique : "a-<hex>" pour un avion, "b-<mmsi>" pour un bateau. */
  id: string;
  genre: "avion" | "bateau";
  /** Nom affiché : indicatif du vol ou nom du bateau. */
  libelle: string;
  /** Distance en kilomètres. */
  distance: number;
};

/** Le texte d'une alerte, prêt à afficher ou à envoyer en notification. */
export type MessageAlerte = { titre: string; corps: string; favori: boolean };

/**
 * Les éléments présents maintenant qui n'ont encore jamais déclenché d'alerte.
 * `dejaSignales` est mis à jour (on y ajoute les nouveaux).
 */
export function nouveauxArrivants(proches: Proximite[], dejaSignales: Set<string>): Proximite[] {
  const nouveaux = proches.filter((p) => !dejaSignales.has(p.id));
  for (const p of nouveaux) dejaSignales.add(p.id);
  return nouveaux;
}

/** Formate une distance courte pour une notification : "800 m", "4 km". */
function distanceCourte(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${Math.round(km)} km`;
}

/**
 * Prépare les messages d'alerte pour une liste de nouveaux arrivants.
 * Un message par favori ; les autres sont regroupés en un seul message.
 * Si `favorisSeulement` est vrai, seuls les favoris donnent une alerte.
 */
export function messagesAlerte(
  nouveaux: Proximite[],
  favoris: Set<string>,
  favorisSeulement: boolean,
): MessageAlerte[] {
  const messages: MessageAlerte[] = [];
  const autres: Proximite[] = [];
  for (const p of nouveaux) {
    if (favoris.has(p.id)) {
      messages.push({
        titre: `⭐ ${p.libelle} approche`,
        corps: `${p.genre === "avion" ? "Avion" : "Bateau"} favori à ${distanceCourte(p.distance)} de toi.`,
        favori: true,
      });
    } else {
      autres.push(p);
    }
  }
  if (!favorisSeulement && autres.length > 0) {
    const tries = [...autres].sort((a, b) => a.distance - b.distance);
    const noms = tries.slice(0, 3).map((p) => `${p.libelle} (${distanceCourte(p.distance)})`).join(", ");
    const suite = tries.length > 3 ? ` et ${tries.length - 3} autre${tries.length - 3 > 1 ? "s" : ""}` : "";
    messages.push({
      titre: tries.length === 1 ? "Nouveau dans ton rayon" : `${tries.length} nouveaux dans ton rayon`,
      corps: `${noms}${suite}.`,
      favori: false,
    });
  }
  return messages;
}
