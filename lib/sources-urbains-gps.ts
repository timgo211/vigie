// Côté serveur : lire les positions GPS des bus et trams (réseaux de RESEAUX_GPS).
import type { Zone } from "./bateaux.ts";
import type { Train } from "./trains-monde.ts";
import { convertirPositions, lireInfosReseau, reseauxDansZone, type InfosReseau } from "./urbains-gps.ts";

const DELAI_MAX_MS = 10_000;
/** Les positions changent toutes les quelques secondes : cache court. */
const CACHE_POSITIONS_MS = 5_000;
/** Lignes et destinations (GTFS statique) : une fois par jour. */
const CACHE_INFOS_MS = 24 * 3_600_000;
const AGENT = "Vigie/1.0 (+https://github.com/timgo211/vigie)";

const positions = new Map<string, { date: number; donnees: Uint8Array }>();
const infos = new Map<string, { date: number; infos: InfosReseau | null }>();

async function telecharger(url: string): Promise<Uint8Array> {
  const r = await fetch(url, { signal: AbortSignal.timeout(DELAI_MAX_MS), cache: "no-store", headers: { "User-Agent": AGENT } });
  if (!r.ok) throw new Error(`${url} a répondu ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

/** Les bus, trams et métros (vrai GPS) dans la zone de la carte. */
export async function vehiculesGpsDansZone(zone: Zone): Promise<Train[]> {
  if (process.env.TRAINS_DEMO === "1") {
    const { vehiculesGpsExemple } = await import("./exemple-urbains-gps.ts");
    return vehiculesGpsExemple(zone);
  }
  const resultats = await Promise.all(reseauxDansZone(zone).map(async (reseau) => {
    try {
      // Les lignes : si le GTFS ne se charge pas, on affiche quand même les véhicules.
      let i = infos.get(reseau.id);
      if (!i || Date.now() - i.date > CACHE_INFOS_MS) {
        let lues: InfosReseau | null = null;
        try { lues = lireInfosReseau(await telecharger(reseau.gtfs)); } catch (e) { console.error(`GTFS ${reseau.id} :`, e); }
        // En cas d'échec, on réessaie dans 10 minutes (pas à chaque appel).
        i = { date: lues ? Date.now() : Date.now() - CACHE_INFOS_MS + 600_000, infos: lues };
        infos.set(reseau.id, i);
      }
      let p = positions.get(reseau.id);
      if (!p || Date.now() - p.date > CACHE_POSITIONS_MS) {
        p = { date: Date.now(), donnees: await telecharger(reseau.positions) };
        positions.set(reseau.id, p);
      }
      return convertirPositions(p.donnees, reseau, i.infos, zone);
    } catch (e) {
      console.error(`Positions ${reseau.id} :`, e);
      return [];
    }
  }));
  return resultats.flat();
}
