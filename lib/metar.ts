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
