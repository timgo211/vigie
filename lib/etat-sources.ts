// Côté serveur : l'état de chaque source de données (voyant de panne).
// Chaque route note si sa source a répondu ; /api/etat renvoie le tableau.
// En mémoire seulement : remis à zéro quand le serveur redémarre.

export type EtatSource = {
  /** Dernière réponse correcte (ms), ou null. */
  ok: number | null;
  /** Dernier échec (ms) et son explication, ou null. */
  panne: { date: number; detail: string } | null;
};

/** Les sources affichées, avec leur nom en clair. */
export const SOURCES: Record<string, string> = {
  avions: "Avions (adsb.fi / adsb.lol)",
  bateaux: "Bateaux (Open Waters)",
  trains: "Trains France (SNCF)",
  "trains-monde": "Trains du monde (Transitous)",
  satellites: "Satellites (CelesTrak via GitHub)",
  lancements: "Lancements (The Space Devs)",
  "meteo-espace": "Météo de l'espace (NOAA)",
  metar: "Météo des aéroports (METAR)",
  escales: "Escales (Global Fishing Watch)",
  webcams: "Webcams (Windy)",
};

const etats = new Map<string, EtatSource>();

/** Note le résultat d'un appel à une source. */
export function noterSource(source: string, reussi: boolean, detail = "", maintenant = Date.now()): void {
  const e = etats.get(source) ?? { ok: null, panne: null };
  if (reussi) e.ok = maintenant;
  else e.panne = { date: maintenant, detail: detail.slice(0, 200) };
  etats.set(source, e);
}

/** En panne = le dernier appel a échoué (après la dernière réussite). */
export function enPanne(e: EtatSource): boolean {
  return !!e.panne && (e.ok === null || e.panne.date > e.ok);
}

export function tableauSources(): { id: string; nom: string; etat: "ok" | "panne" | "inconnu"; depuis: number | null; detail: string | null }[] {
  return Object.entries(SOURCES).map(([id, nom]) => {
    const e = etats.get(id);
    if (!e) return { id, nom, etat: "inconnu" as const, depuis: null, detail: null };
    const panne = enPanne(e);
    return { id, nom, etat: panne ? "panne" as const : "ok" as const, depuis: panne ? e.panne!.date : e.ok, detail: panne ? e.panne!.detail : null };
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
