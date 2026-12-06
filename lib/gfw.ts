// Escales passées d'un navire, via Global Fishing Watch (API gratuite pour un
// usage non commercial, jeton personnel, citer « Global Fishing Watch »).
// Le jeton (GFW_TOKEN) reste sur le serveur : jamais dans l'appli ni dans le code.
//
// Ce fichier ne contient que la logique (testable sans réseau).

export type Escale = {
  port: string;
  pays: string | null;
  arrivee: number;
  depart: number | null;
};

/** L'identifiant GFW du navire, d'après la recherche par MMSI (ou null). */
export function idDepuisRecherche(reponse: unknown, mmsi: number): string | null {
  const entrees = (reponse as { entries?: { selfReportedInfo?: { id?: string; ssvid?: string }[] }[] } | null)?.entries ?? [];
  for (const e of entrees) {
    for (const info of e.selfReportedInfo ?? []) {
      if (info.id && info.ssvid === String(mmsi)) return info.id;
    }
  }
  return entrees[0]?.selfReportedInfo?.[0]?.id ?? null;
}

type Mouillage = { name?: string; flag?: string };

/** Lit la réponse des événements « port visits » : de la plus récente à la plus ancienne. */
export function convertirEscales(reponse: unknown): Escale[] {
  const entrees = (reponse as { entries?: Record<string, unknown>[] } | null)?.entries ?? [];
  const escales: Escale[] = [];
  for (const e of entrees) {
    const visite = (e.port_visit ?? {}) as { intermediateAnchorage?: Mouillage; startAnchorage?: Mouillage; endAnchorage?: Mouillage };
    const lieu = visite.intermediateAnchorage ?? visite.startAnchorage ?? visite.endAnchorage;
    const arrivee = Date.parse(String(e.start ?? ""));
    if (!lieu?.name || Number.isNaN(arrivee)) continue;
    const depart = Date.parse(String(e.end ?? ""));
    escales.push({ port: lieu.name, pays: lieu.flag ?? null, arrivee, depart: Number.isNaN(depart) ? null : depart });
  }
  return escales.sort((a, b) => b.arrivee - a.arrivee);
}
