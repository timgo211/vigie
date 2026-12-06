// Alertes "autour de moi" : repérer ce qui vient d'entrer dans le rayon.
//
// À chaque rafraîchissement, on compare la liste de ce qui est dans le rayon
// avec la précédente. Ce qui n'y était pas = un "nouvel arrivant".
// On ne prévient qu'une fois par appareil et par session, pour ne pas
// recevoir dix notifications pour le même avion qui tourne en rond.

/** Un élément dans le rayon, réduit à ce dont l'alerte a besoin. */
export type Proximite = {
  /** Identifiant unique : "a-<hex>" (avion), "b-<mmsi>" (bateau), "t-<code>" (train). */
  id: string;
  genre: "avion" | "bateau" | "train";
  /** Nom affiché : indicatif du vol, nom du bateau ou du train. */
  libelle: string;
  /** Distance en kilomètres. */
  distance: number;
  /** Vol spécial (A380, Canadair…) : « 🐳 Airbus A380 », sinon absent. */
  special?: string;
};

/** Le mot affiché dans une alerte pour chaque genre. */
const MOTS = { avion: "Avion", bateau: "Bateau", train: "Train" } as const;

/**
 * Identifiant court d'un train pour les alertes : "t-" + une empreinte de son
 * identifiant Transitous (trop long et plein de caractères spéciaux).
 */
export function idTrain(idTransitous: string): string {
  // Empreinte FNV-1a sur 32 bits, écrite en base 36 (7 caractères au plus).
  let h = 0x811c9dc5;
  for (let i = 0; i < idTransitous.length; i++) {
    h ^= idTransitous.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `t-${h.toString(36)}`;
}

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
 * Un message par favori et par vol spécial ; les autres sont regroupés en un seul message.
 * Si `favorisSeulement` est vrai, seuls les favoris et les vols spéciaux donnent une alerte.
 * Si `speciauxSeulement` est vrai, pareil : favoris et vols spéciaux uniquement.
 */
export function messagesAlerte(
  nouveaux: Proximite[],
  favoris: Set<string>,
  favorisSeulement: boolean,
  speciauxSeulement = false,
): MessageAlerte[] {
  const messages: MessageAlerte[] = [];
  const autres: Proximite[] = [];
  for (const p of nouveaux) {
    if (favoris.has(p.id)) {
      messages.push({
        titre: `⭐ ${p.libelle} approche`,
        corps: `${MOTS[p.genre]} favori à ${distanceCourte(p.distance)} de toi.${p.special ? ` ${p.special}.` : ""}`,
        favori: true,
      });
    } else if (p.special) {
      messages.push({
        titre: `✨ ${p.special} en vue`,
        corps: `${p.libelle} à ${distanceCourte(p.distance)} de toi. Lève les yeux !`,
        favori: true, // vibration et notification à part, comme un favori
      });
    } else {
      autres.push(p);
    }
  }
  if (!favorisSeulement && !speciauxSeulement && autres.length > 0) {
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
