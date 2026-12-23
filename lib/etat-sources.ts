// Côté serveur : l'état de chaque source de données (voyant de panne).
// Chaque route note si sa source a répondu ; /api/etat renvoie le tableau.
// En mémoire seulement : remis à zéro quand le serveur redémarre.

export type EtatSource = {
  /** Dernière réponse correcte (ms), ou null. */
  ok: number | null;
  /** Dernier échec (ms) et son explication, ou null. */
  panne: { date: number; detail: string } | null;
  /** Nombre d'échecs de suite (remis à 0 à chaque réussite). */
  echecs?: number;
};

/** Une panne n'allume le voyant qu'après 2 échecs de suite (un délai dépassé isolé arrive). */
const ECHECS_PANNE = 2;
/** Une panne sans nouvel essai depuis 30 min n'est plus comptée (on ne sait plus). */
const PANNE_PERIMEE_MS = 30 * 60_000;

/** Les sources affichées, avec leur nom en clair. */
export const SOURCES: Record<string, string> = {
  avions: "Avions (adsb.fi / adsb.lol / airplanes.live)",
  bateaux: "Bateaux (Open Waters)",
  trains: "Trains France (SNCF)",
  "trains-monde": "Trains du monde (Transitous)",
  satellites: "Satellites (CelesTrak via GitHub)",
  lancements: "Lancements (The Space Devs)",
  "meteo-espace": "Météo de l'espace (NOAA)",
  metar: "Météo des aéroports (METAR)",
  liveatc: "Radio des tours (LiveATC)",
  escales: "Escales (Global Fishing Watch)",
  webcams: "Webcams (Windy)",
};

const etats = new Map<string, EtatSource>();

/** Note le résultat d'un appel à une source. */
export function noterSource(source: string, reussi: boolean, detail = "", maintenant = Date.now()): void {
  const e = etats.get(source) ?? { ok: null, panne: null, echecs: 0 };
  if (reussi) { e.ok = maintenant; e.echecs = 0; }
  else { e.panne = { date: maintenant, detail: detail.slice(0, 200) }; e.echecs = (e.echecs ?? 0) + 1; }
  etats.set(source, e);
}

/** Le dernier appel a-t-il échoué (après la dernière réussite) ? */
export function dernierEchec(e: EtatSource): boolean {
  return !!e.panne && (e.ok === null || e.panne.date > e.ok);
}

/**
 * En panne = au moins 2 échecs de suite, le dernier il y a moins de 30 min.
 * Un échec isolé (délai dépassé une fois) n'allume pas le voyant.
 */
export function enPanne(e: EtatSource, maintenant = Date.now()): boolean {
  return dernierEchec(e) && (e.echecs ?? 1) >= ECHECS_PANNE && maintenant - e.panne!.date < PANNE_PERIMEE_MS;
}

export function tableauSources(maintenant = Date.now()): { id: string; nom: string; etat: "ok" | "panne" | "inconnu"; depuis: number | null; detail: string | null }[] {
  return Object.entries(SOURCES).map(([id, nom]) => {
    const e = etats.get(id);
    if (!e) return { id, nom, etat: "inconnu" as const, depuis: null, detail: null };
    const panne = enPanne(e, maintenant);
    if (panne) return { id, nom, etat: "panne" as const, depuis: e.panne!.date, detail: e.panne!.detail };
    // Échec passager : pas de voyant, mais on le dit dans le détail.
    const passager = dernierEchec(e) ? `dernier essai raté : ${e.panne!.detail}` : null;
    if (e.ok === null) return { id, nom, etat: "inconnu" as const, depuis: null, detail: passager };
    return { id, nom, etat: "ok" as const, depuis: e.ok, detail: passager };
  });
}

/** Petit utilitaire : exécute un appel et note le résultat. */
export async function suivre<T>(source: string, appel: () => Promise<T>): Promise<T> {
  try {
    const r = await appel();
    noterSource(source, true);
    return r;
  } catch (e) {
    noterSource(source, false, e instanceof Error ? e.message : String(e));
    throw e;
  }
}
