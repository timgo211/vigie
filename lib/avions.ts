// Ce fichier décrit ce qu'est un "avion" dans Vigie,
// et transforme les données brutes d'adsb.lol en données simples.

/** Un avion tel qu'on l'utilise dans l'application. */
export type Avion = {
  /** Identifiant unique de l'émetteur (code hexadécimal OACI). */
  hex: string;
  /** Indicatif du vol, par exemple "AFR123". Peut être vide. */
  indicatif: string;
  /** Immatriculation, par exemple "F-GKXA". */
  immatriculation: string | null;
  /** Type d'appareil, par exemple "A320". */
  type: string | null;
  latitude: number;
  longitude: number;
  /** Altitude en pieds, ou "sol" si l'avion est au sol. */
  altitude: number | "sol" | null;
  /** Vitesse sol en nœuds. */
  vitesse: number | null;
  /** Cap en degrés (0 = nord, 90 = est). */
  cap: number | null;
  /** Vitesse verticale en pieds par minute (positive = monte). */
  vitesseVerticale: number | null;
  /** Code transpondeur à 4 chiffres (7700 = urgence). */
  squawk: string | null;
};

/** Un avion tel que l'API adsb.lol le renvoie (seulement les champs utiles). */
export type AvionBrut = {
  hex?: string;
  flight?: string;
  r?: string;
  t?: string;
  lat?: number;
  lon?: number;
  alt_baro?: number | "ground";
  gs?: number;
  track?: number;
  true_heading?: number;
  baro_rate?: number;
  geom_rate?: number;
  squawk?: string;
};

/**
 * Convertit la réponse brute d'adsb.lol en liste d'avions.
 * Les avions sans position sont ignorés : on ne peut pas les afficher.
 */
export function convertirAvions(reponse: { ac?: AvionBrut[] }): Avion[] {
  const liste = reponse.ac ?? [];
  const avions: Avion[] = [];

  for (const brut of liste) {
    if (!brut.hex || typeof brut.lat !== "number" || typeof brut.lon !== "number") {
      continue;
    }
    avions.push({
      hex: brut.hex,
      indicatif: (brut.flight ?? "").trim(),
      immatriculation: brut.r ?? null,
      type: brut.t ?? null,
      latitude: brut.lat,
      longitude: brut.lon,
      altitude: brut.alt_baro === "ground" ? "sol" : (brut.alt_baro ?? null),
      vitesse: brut.gs ?? null,
      // On préfère la route suivie ; sinon le cap vrai.
      cap: brut.track ?? brut.true_heading ?? null,
      vitesseVerticale: brut.baro_rate ?? brut.geom_rate ?? null,
      squawk: brut.squawk ?? null,
    });
  }

  return avions;
}

/** Nettoie un indicatif tapé par l'utilisateur : majuscules, sans espaces. */
export function nettoyerIndicatif(texte: string): string {
  return texte.toUpperCase().replace(/[^A-Z0-9]/g, "");
}
