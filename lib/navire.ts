// Détails d'un bateau (source : Open Waters, gratuit, sans jeton) :
// pavillon, indicatif radio, dimensions, destination et heure d'arrivée
// annoncées par l'équipage, et le trajet réel des dernières heures.
// Ce fichier ne fait que convertir les réponses (testable sans réseau).

/** Les détails d'un bateau, tels qu'affichés dans sa fiche. */
export type InfosNavire = {
  pavillon: string | null;
  indicatifRadio: string | null;
  imo: number | null;
  /** Longueur et largeur en mètres. */
  longueur: number | null;
  largeur: number | null;
  /** Tirant d'eau actuel en mètres (profondeur sous la coque). */
  tirantEau: number | null;
  destination: string | null;
  /** Heure d'arrivée annoncée par l'équipage (millisecondes depuis 1970). */
  eta: number | null;
  /** Ville ou région la plus proche. */
  pres: string | null;
  anneeConstruction: number | null;
  proprietaire: string | null;
  portAttache: string | null;
  photo: string | null;
  /** Statut de navigation annoncé (en route, au mouillage, à quai…). */
  statut: string | null;
  /** Dernier message reçu (ms) et première fois vu par le réseau (ms). */
  vuLe: number | null;
  premiereFois: number | null;
  /** Jauge brute et port en lourd (tonnes). */
  jauge: number | null;
  portEnLourd: number | null;
  constructeur: string | null;
  exploitant: string | null;
  anciensNoms: string[];
  wikipedia: string | null;
};

/** Le trajet réel : liste de [longitude, latitude], du plus ancien au plus récent. */
export type TraceNavire = [number, number][];

type ReponseDetail = {
  properties?: {
    flag?: string; callsign?: string; imo?: number; destination?: string; eta?: string;
    draught?: number; length?: number; beam?: number; near?: string;
    nav_status?: number; seen?: string; first_seen?: string;
    to_bow?: number; to_stern?: number; to_port?: number; to_starboard?: number;
    particulars?: {
      length?: number; beam?: number; year_built?: number; owner?: string; operator?: string;
      home_port?: string; image?: string; gross_tonnage?: number; deadweight?: number;
      builder?: string; former_names?: string[]; wikipedia?: string;
    };
  };
} | null;

type ReponseTrace = { geometry?: { type?: string; coordinates?: unknown } | null } | null;

/** Un nombre positif, ou null (l'AIS met souvent 0 pour "inconnu"). */
function positif(n: number | undefined): number | null {
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null;
}

/** Statuts de navigation AIS en clair. */
const STATUTS: Record<number, string> = {
  0: "En route (moteur)", 1: "Au mouillage", 2: "Non manœuvrant", 3: "Manœuvre restreinte",
  4: "Gêné par son tirant d'eau", 5: "À quai", 6: "Échoué", 7: "En pêche", 8: "En route (voile)",
  14: "Signal de détresse (AIS-SART)",
};

function date(texte: string | undefined): number | null {
  const d = texte ? Date.parse(texte) : NaN;
  return Number.isNaN(d) ? null : d;
}

/** "FR" → "🇫🇷 FR" (un code pays à 2 lettres devient un drapeau). */
export function drapeau(code: string | undefined): string | null {
  if (!code) return null;
  const c = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return c || null;
  const emoji = String.fromCodePoint(...[...c].map((l) => 0x1f1e6 + l.charCodeAt(0) - 65));
  return `${emoji} ${c}`;
}

/**
 * L'heure d'arrivée AIS n'a pas d'année (juste mois, jour, heure) : la source
 * en met parfois une fausse (2001…). On la place dans l'année qui la rend la
 * plus proche d'aujourd'hui.
 */
export function corrigerAnnee(eta: number, maintenant = Date.now()): number {
  const d = new Date(eta);
  const annee = new Date(maintenant).getUTCFullYear();
  let meilleure = eta;
  let ecart = Infinity;
  for (const a of [annee - 1, annee, annee + 1]) {
    const essai = Date.UTC(a, d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes());
    if (Math.abs(essai - maintenant) < ecart) { ecart = Math.abs(essai - maintenant); meilleure = essai; }
  }
  return meilleure;
}

export function convertirDetail(reponse: ReponseDetail, maintenant = Date.now()): InfosNavire {
  const p = reponse?.properties ?? {};
  const r = p.particulars ?? {};
  // Dimensions : celles du registre si on les a, sinon celles annoncées par AIS
  // (position de l'antenne : avant + arrière = longueur, bâbord + tribord = largeur).
  const longueurAis = positif((p.to_bow ?? 0) + (p.to_stern ?? 0)) ?? positif(p.length);
  const largeurAis = positif((p.to_port ?? 0) + (p.to_starboard ?? 0)) ?? positif(p.beam);
  const eta = p.eta ? Date.parse(p.eta) : NaN;
  return {
    pavillon: drapeau(p.flag),
    indicatifRadio: p.callsign?.trim() || null,
    imo: positif(p.imo),
    longueur: positif(r.length) ?? longueurAis,
    largeur: positif(r.beam) ?? largeurAis,
    tirantEau: positif(p.draught),
    destination: p.destination?.trim() || null,
    eta: Number.isNaN(eta) ? null : corrigerAnnee(eta, maintenant),
    pres: p.near?.trim() || null,
    anneeConstruction: positif(r.year_built),
    proprietaire: r.owner?.trim() || null,
    portAttache: r.home_port?.trim() || null,
    photo: r.image && /^https:\/\//.test(r.image) ? r.image : null,
    statut: typeof p.nav_status === "number" ? (STATUTS[p.nav_status] ?? null) : null,
    vuLe: date(p.seen),
    premiereFois: date(p.first_seen),
    jauge: positif(r.gross_tonnage),
    portEnLourd: positif(r.deadweight),
    constructeur: r.builder?.trim() || null,
    exploitant: r.operator?.trim() || null,
    anciensNoms: Array.isArray(r.former_names) ? r.former_names.filter((n) => typeof n === "string").slice(-5) : [],
    wikipedia: r.wikipedia && /^https:\/\//.test(r.wikipedia) ? r.wikipedia : null,
  };
}

export function convertirTrace(reponse: ReponseTrace): TraceNavire {
  const g = reponse?.geometry;
  if (g?.type !== "LineString" || !Array.isArray(g.coordinates)) return [];
  return (g.coordinates as unknown[]).filter(
    (c): c is [number, number] => Array.isArray(c) && typeof c[0] === "number" && typeof c[1] === "number",
  );
}
