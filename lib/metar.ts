// La météo officielle d'un aéroport (METAR), en clair.
// Source : aviationweather.gov (NOAA, service public américain, gratuit, sans clé,
// 100 demandes par minute au plus).

export type Metar = {
  /** Le message METAR brut, tel que lu par les pilotes. */
  brut: string;
  /** Heure de l'observation (ms). */
  heure: number | null;
  temperature: number | null;
  pointRosee: number | null;
  /** Vent : direction (degrés, ou "variable") et vitesse/rafales en nœuds. */
  ventDirection: number | "variable" | null;
  ventNoeuds: number | null;
  rafalesNoeuds: number | null;
  /** Visibilité en texte (ex. "10 km ou plus"). */
  visibilite: string | null;
  /** Pression au niveau de la mer (hPa). */
  qnh: number | null;
  /** Nuages, ex. ["Fragmenté à 1 000 m"]. */
  nuages: string[];
  /** Catégorie de vol : VFR (beau), MVFR, IFR, LIFR (très mauvais). */
  categorie: string | null;
};

const COUVERTURE: Record<string, string> = {
  FEW: "Quelques nuages", SCT: "Épars", BKN: "Fragmenté", OVC: "Couvert", VV: "Ciel invisible",
};

function nombre(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

/** Lit la réponse JSON de /api/data/metar (une liste, on prend le premier). */
export function convertirMetar(reponse: unknown): Metar | null {
  const m = (Array.isArray(reponse) ? reponse[0] : null) as Record<string, unknown> | null;
  if (!m || typeof m.rawOb !== "string") return null;
  const obs = nombre(m.obsTime);
  const wdir = m.wdir === "VRB" ? "variable" : nombre(m.wdir);
  // Visibilité en milles terrestres : "6+" veut dire 10 km ou plus.
  const visib = m.visib;
  let visibilite: string | null = null;
  if (typeof visib === "string" && visib.endsWith("+")) visibilite = "10 km ou plus";
  else if (nombre(visib) !== null) visibilite = `${(nombre(visib)! * 1.609).toFixed(1).replace(".", ",")} km`;
  const nuages = Array.isArray(m.clouds)
    ? (m.clouds as { cover?: string; base?: number }[])
        .filter((c) => c.cover && COUVERTURE[c.cover])
        .map((c) => `${COUVERTURE[c.cover!]}${typeof c.base === "number" ? ` à ${Math.round((c.base * 0.3048) / 10) * 10} m` : ""}`)
    : [];
  return {
    brut: m.rawOb,
    heure: obs !== null ? obs * 1000 : null,
    temperature: nombre(m.temp),
    pointRosee: nombre(m.dewp),
    ventDirection: wdir,
    ventNoeuds: nombre(m.wspd),
    rafalesNoeuds: nombre(m.wgst),
    visibilite,
    qnh: nombre(m.altim),
    nuages,
    categorie: typeof m.fltCat === "string" ? m.fltCat : null,
  };
}

/**
 * Source de secours : le fichier texte de la NOAA (tgftp.nws.noaa.gov), 2 lignes :
 * la date puis le METAR brut. On en tire l'essentiel (vent, température, pression, visibilité).
 */
export function metarDepuisTexte(texte: string): Metar | null {
  const lignes = texte.trim().split(/\r?\n/);
  const brut = (lignes.length > 1 ? lignes[1] : lignes[0] ?? "").trim();
  if (!/^[A-Z0-9]{4} \d{6}Z/.test(brut)) return null;
  const date = lignes.length > 1 ? Date.parse(lignes[0].trim().replace(/\//g, "-").replace(" ", "T") + ":00Z") : NaN;
  const vent = brut.match(/ (VRB|\d{3})(\d{2,3})(?:G(\d{2,3}))?KT\b/);
  const temp = brut.match(/ (M?\d{2})\/(M?\d{2})?\b/);
  const deg = (t: string | undefined) => (t ? (t.startsWith("M") ? -Number(t.slice(1)) : Number(t)) : null);
  const qnh = brut.match(/ Q(\d{4})\b/);
  const qnhPouces = brut.match(/ A(\d{4})\b/);
  const vis = brut.match(/ (\d{4}) /);
  const nuages = [...brut.matchAll(/ (FEW|SCT|BKN|OVC|VV)(\d{3})/g)].map(
    ([, c, h]) => `${COUVERTURE[c]} à ${Math.round((Number(h) * 100 * 0.3048) / 10) * 10} m`,
  );
  return {
    brut,
    heure: Number.isFinite(date) ? date : null,
    temperature: temp ? deg(temp[1]) : null,
    pointRosee: temp ? deg(temp[2]) : null,
    ventDirection: vent ? (vent[1] === "VRB" ? "variable" : Number(vent[1])) : null,
    ventNoeuds: vent ? Number(vent[2]) : null,
    rafalesNoeuds: vent?.[3] ? Number(vent[3]) : null,
    visibilite: / CAVOK\b/.test(brut) || vis?.[1] === "9999" ? "10 km ou plus" : vis ? `${(Number(vis[1]) / 1000).toFixed(1).replace(".", ",")} km` : null,
    qnh: qnh ? Number(qnh[1]) : qnhPouces ? Math.round(Number(qnhPouces[1]) * 0.3386389) : null,
    nuages,
    categorie: null,
  };
}
