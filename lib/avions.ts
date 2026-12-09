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
  /** Détails supplémentaires (affichés dans la fiche), quand l'avion les envoie. */
  plus?: DetailsAvion;
};

/** Ce que l'avion envoie en plus (ADS-B), pour la fiche détaillée. */
export type DetailsAvion = {
  /** Altitude GPS en pieds. */
  altitudeGps?: number;
  /** Altitude choisie par le pilote (pilote automatique), en pieds. */
  altitudeVisee?: number;
  /** Vitesse indiquée et vitesse vraie (nœuds), nombre de Mach. */
  vitesseAir?: number;
  vitesseVraie?: number;
  mach?: number;
  /** Vent calculé à l'altitude de l'avion : vitesse (nœuds) et direction (°). */
  ventVitesse?: number;
  ventDirection?: number;
  /** Température extérieure en °C. */
  temperature?: number;
  /** Catégorie ADS-B (A1 léger … A5 gros porteur, A7 hélicoptère…). */
  categorie?: string;
  /** Description du modèle (ex. "AIRBUS A-320") et exploitant. */
  description?: string;
  exploitant?: string;
  /** Année de construction. */
  annee?: number;
  militaire?: boolean;
  /** Marqué « intéressant » par la base de données ADS-B (appareil remarquable : rare, historique, VIP…). */
  interessant?: boolean;
  /** Urgence déclarée (ex. "general", "minfuel"). */
  urgence?: string;
  /** Secondes depuis le dernier message reçu. */
  vuIlYa?: number;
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
  alt_geom?: number;
  nav_altitude_mcp?: number;
  nav_altitude_fms?: number;
  ias?: number;
  tas?: number;
  mach?: number;
  ws?: number;
  wd?: number;
  oat?: number;
  category?: string;
  desc?: string;
  ownOp?: string;
  year?: string | number;
  dbFlags?: number;
  emergency?: string;
  seen?: number;
};

/** Garde seulement les champs renseignés (réponse plus légère). */
function sansVides<T extends object>(objet: T): T | undefined {
  const propre = Object.fromEntries(Object.entries(objet).filter(([, v]) => v !== undefined && v !== null && v !== "")) as T;
  return Object.keys(propre).length > 0 ? propre : undefined;
}

/** Les détails supplémentaires d'un avion brut. */
function details(b: AvionBrut): DetailsAvion | undefined {
  const annee = Number(b.year);
  return sansVides<DetailsAvion>({
    altitudeGps: b.alt_geom,
    altitudeVisee: b.nav_altitude_mcp ?? b.nav_altitude_fms,
    vitesseAir: b.ias,
    vitesseVraie: b.tas,
    mach: b.mach,
    ventVitesse: b.ws,
    ventDirection: b.wd,
    temperature: b.oat,
    categorie: b.category,
    description: b.desc?.trim(),
    exploitant: b.ownOp?.trim(),
    annee: Number.isInteger(annee) && annee > 1900 ? annee : undefined,
    militaire: typeof b.dbFlags === "number" && (b.dbFlags & 1) === 1 ? true : undefined,
    interessant: typeof b.dbFlags === "number" && (b.dbFlags & 2) === 2 ? true : undefined,
    urgence: b.emergency && b.emergency !== "none" ? b.emergency : undefined,
    vuIlYa: b.seen,
  });
}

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
      ...(details(brut) ? { plus: details(brut) } : {}),
    });
  }

  return avions;
}

/** Nettoie un indicatif tapé par l'utilisateur : majuscules, sans espaces. */
export function nettoyerIndicatif(texte: string): string {
  return texte.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Préfixes d'immatriculation → pays (les plus courants). */
const PREFIXES: [string, string][] = [
  ["F-", "France"], ["D-", "Allemagne"], ["G-", "Royaume-Uni"], ["EI-", "Irlande"], ["EC-", "Espagne"],
  ["I-", "Italie"], ["HB-", "Suisse"], ["OO-", "Belgique"], ["PH-", "Pays-Bas"], ["LX-", "Luxembourg"],
  ["OE-", "Autriche"], ["CS-", "Portugal"], ["SE-", "Suède"], ["LN-", "Norvège"], ["OY-", "Danemark"],
  ["OH-", "Finlande"], ["SP-", "Pologne"], ["OK-", "Tchéquie"], ["HA-", "Hongrie"], ["YR-", "Roumanie"],
  ["SX-", "Grèce"], ["TC-", "Turquie"], ["9H-", "Malte"], ["5B-", "Chypre"], ["TF-", "Islande"],
  ["ES-", "Estonie"], ["YL-", "Lettonie"], ["LY-", "Lituanie"], ["LZ-", "Bulgarie"], ["9A-", "Croatie"],
  ["S5-", "Slovénie"], ["OM-", "Slovaquie"], ["UR-", "Ukraine"], ["RA-", "Russie"], ["4X-", "Israël"],
  ["A6-", "Émirats arabes unis"], ["A7-", "Qatar"], ["HZ-", "Arabie saoudite"], ["SU-", "Égypte"],
  ["CN-", "Maroc"], ["7T-", "Algérie"], ["TS-", "Tunisie"], ["ZS-", "Afrique du Sud"], ["ET-", "Éthiopie"],
  ["5Y-", "Kenya"], ["VT-", "Inde"], ["AP-", "Pakistan"], ["B-", "Chine / Taïwan / Hong Kong"], ["JA", "Japon"],
  ["HL", "Corée du Sud"], ["9V-", "Singapour"], ["9M-", "Malaisie"], ["HS-", "Thaïlande"], ["PK-", "Indonésie"],
  ["RP-", "Philippines"], ["VH-", "Australie"], ["ZK-", "Nouvelle-Zélande"], ["C-", "Canada"], ["XA-", "Mexique"],
  ["PP-", "Brésil"], ["PR-", "Brésil"], ["PT-", "Brésil"], ["PS-", "Brésil"], ["LV-", "Argentine"], ["CC-", "Chili"],
  ["HK-", "Colombie"], ["OB-", "Pérou"], ["N", "États-Unis"],
];

/** Le pays d'immatriculation d'un avion, d'après le début de son immatriculation. */
export function paysImmatriculation(immatriculation: string | null): string | null {
  if (!immatriculation) return null;
  const r = immatriculation.toUpperCase();
  // Les préfixes les plus longs d'abord (ex. "EI-" avant "E").
  const trouve = [...PREFIXES].sort((a, b) => b[0].length - a[0].length).find(([p]) => r.startsWith(p));
  if (!trouve) return null;
  // "N" seul : seulement si suivi d'un chiffre (N123AB), pour éviter les faux positifs.
  if (trouve[0] === "N" && !/^N\d/.test(r)) return null;
  return trouve[1];
}

/** Catégorie ADS-B en clair. */
export function categorieEnClair(code: string | undefined): string | null {
  const noms: Record<string, string> = {
    A1: "Avion léger", A2: "Avion moyen (< 34 t)", A3: "Avion moyen-gros (< 136 t)", A4: "Gros porteur (B757)",
    A5: "Très gros porteur (> 136 t)", A6: "Avion très rapide", A7: "Hélicoptère",
    B1: "Planeur", B2: "Ballon / dirigeable", B4: "ULM", B6: "Drone", B7: "Engin spatial",
    C1: "Véhicule d'aéroport (urgence)", C2: "Véhicule d'aéroport",
  };
  return code ? (noms[code] ?? null) : null;
}
