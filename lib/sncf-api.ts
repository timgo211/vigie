// Prochains départs officiels d'une gare via l'API SNCF (Navitia).
// Offre gratuite « Développeur » : 5 000 requêtes par jour, avec une clé
// personnelle (SNCF_API_KEY sur Netlify, jamais dans le code).
// Plus complet que le flux GTFS-RT : direction exacte, heure prévue et heure réelle.
//
// Ce fichier ne contient que la logique (testable sans réseau).
import type { Depart } from "./trains.ts";

/** "20261206T184500" (heure de Paris) → millisecondes. */
export function heureParis(texte: string | undefined): number | null {
  const m = texte?.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/);
  if (!m) return null;
  const commeUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  // Décalage de Paris à ce moment-là (+1 h l'hiver, +2 h l'été).
  const d = new Date(commeUtc);
  const enParis = Date.parse(d.toLocaleString("en-US", { timeZone: "Europe/Paris" }));
  const enUtc = Date.parse(d.toLocaleString("en-US", { timeZone: "UTC" }));
  return commeUtc - (enParis - enUtc);
}

type DepartNavitia = {
  display_informations?: { commercial_mode?: string; headsign?: string; trip_short_name?: string; direction?: string };
  stop_date_time?: { departure_date_time?: string; base_departure_date_time?: string };
};
type Perturbation = {
  severity?: { effect?: string };
  impacted_objects?: { pt_object?: { name?: string; embedded_type?: string } }[];
};

/** Lit la réponse de /coverage/sncf/stop_areas/stop_area:SNCF:<uic>/departures. */
export function convertirDepartsSncf(reponse: unknown): Depart[] {
  const r = (reponse ?? {}) as { departures?: DepartNavitia[]; disruptions?: Perturbation[] };
  // Trains supprimés : perturbations « NO_SERVICE » qui citent le numéro du train.
  const supprimes = new Set<string>();
  for (const p of r.disruptions ?? []) {
    if (p.severity?.effect !== "NO_SERVICE") continue;
    for (const o of p.impacted_objects ?? []) {
      const nom = o.pt_object?.name;
      if (nom) for (const n of nom.match(/\d{3,6}/g) ?? []) supprimes.add(n);
    }
  }
  const departs: Depart[] = [];
  for (const d of r.departures ?? []) {
    const info = d.display_informations ?? {};
    const prevue = heureParis(d.stop_date_time?.base_departure_date_time ?? d.stop_date_time?.departure_date_time);
    const reelle = heureParis(d.stop_date_time?.departure_date_time);
    if (prevue === null) continue;
    const numero = info.trip_short_name || info.headsign || null;
    departs.push({
      numero,
      categorie: info.commercial_mode || null,
      // "Lyon Part Dieu (Lyon)" → "Lyon Part Dieu"
      destination: info.direction?.replace(/\s*\([^)]*\)\s*$/, "") || null,
      heurePrevue: prevue,
      retardMin: reelle !== null ? Math.max(0, Math.round((reelle - prevue) / 60_000)) : 0,
      supprime: numero !== null && supprimes.has(numero),
    });
  }
  return departs.sort((a, b) => a.heurePrevue - b.heurePrevue);
}
