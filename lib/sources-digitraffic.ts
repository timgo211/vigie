// Côté serveur : appeler Digitraffic (bateaux en eaux finlandaises).
import type { Bateau, Zone } from "./bateaux.ts";
import { centreEtRayon, convertirDigitraffic, toucheDigitraffic, type InfosDigitraffic } from "./digitraffic.ts";

const API = "https://meri.digitraffic.fi/api/ais/v1";
/** Digitraffic demande de se présenter avec cet en-tête. */
const ENTETES = { "Digitraffic-User": "Vigie/1.0", "Accept-Encoding": "gzip" };
const CACHE_POSITIONS_MS = 10_000;
const CACHE_INFOS_MS = 6 * 3_600_000;
/** Positions de moins de 15 minutes. */
const FENETRE_MS = 15 * 60_000;

const positions = new Map<string, { date: number; donnees: unknown }>();
let infos: { date: number; parMmsi: Map<number, InfosDigitraffic> } | null = null;

async function lire(url: string) {
  const r = await fetch(url, { signal: AbortSignal.timeout(8_000), cache: "no-store", headers: ENTETES });
  if (!r.ok) throw new Error(`Digitraffic a répondu ${r.status}`);
  return r.json();
}

/** Les bateaux de la zone vus par Digitraffic ([] hors Finlande ou en cas de panne). */
export async function bateauxDigitraffic(zone: Zone): Promise<Bateau[]> {
  if (!toucheDigitraffic(zone)) return [];
  try {
    // Fiches des navires (noms…) : une liste complète, gardée 6 heures.
    if (!infos || Date.now() - infos.date > CACHE_INFOS_MS) {
      try {
        const liste = (await lire(`${API}/vessels`)) as (InfosDigitraffic & { mmsi?: number })[];
        infos = { date: Date.now(), parMmsi: new Map(liste.filter((v) => typeof v.mmsi === "number").map((v) => [v.mmsi!, v])) };
      } catch (e) {
        console.error("Digitraffic (fiches) :", e);
        infos = { date: Date.now() - CACHE_INFOS_MS + 600_000, parMmsi: infos?.parMmsi ?? new Map() };
      }
    }
    const { latitude, longitude, rayonKm } = centreEtRayon(zone);
    const cle = `${latitude.toFixed(2)},${longitude.toFixed(2)},${rayonKm}`;
    let p = positions.get(cle);
    if (!p || Date.now() - p.date > CACHE_POSITIONS_MS) {
      const depuis = Date.now() - FENETRE_MS;
      p = { date: Date.now(), donnees: await lire(`${API}/locations?latitude=${latitude.toFixed(3)}&longitude=${longitude.toFixed(3)}&radius=${rayonKm}&from=${depuis}`) };
      positions.set(cle, p);
      if (positions.size > 200) positions.clear();
    }
    return convertirDigitraffic(p.donnees as { features?: [] }, infos.parMmsi, zone);
  } catch (e) {
    console.error("Digitraffic :", e);
    return [];
  }
}
