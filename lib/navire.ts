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
};

/** Le trajet réel : liste de [longitude, latitude], du plus ancien au plus récent. */
export type TraceNavire = [number, number][];

type ReponseDetail = {
  properties?: {
    flag?: string; callsign?: string; imo?: number; destination?: string; eta?: string;
    draught?: number; length?: number; beam?: number; near?: string;
    to_bow?: number; to_stern?: number; to_port?: number; to_starboard?: number;
    particulars?: {
      length?: number; beam?: number; year_built?: number; owner?: string; operator?: string;
      home_port?: string; image?: string;
    };
  };
} | null;

type ReponseTrace = { geometry?: { type?: string; coordinates?: unknown } | null } | null;

/** Un nombre positif, ou null (l'AIS met souvent 0 pour "inconnu"). */
function positif(n: number | undefined): number | null {
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null;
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
    proprietaire: r.owner?.trim() || r.operator?.trim() || null,
    portAttache: r.home_port?.trim() || null,
    photo: r.image && /^https:\/\//.test(r.image) ? r.image : null,
  };
}

export function convertirTrace(reponse: ReponseTrace): TraceNavire {
  const g = reponse?.geometry;
  if (g?.type !== "LineString" || !Array.isArray(g.coordinates)) return [];
  return (g.coordinates as unknown[]).filter(
    (c): c is [number, number] => Array.isArray(c) && typeof c[0] === "number" && typeof c[1] === "number",
  );
}
