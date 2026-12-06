// Côté serveur : charger avions et bateaux autour du lieu surveillé.
import { convertirAvions, type Avion } from "./avions.ts";
import { bateauxDansZone, type Bateau } from "./bateaux.ts";
import { avionsExemple } from "./exemple.ts";
import { bateauxExemple } from "./exemple-bateaux.ts";
import { convertirOpenWaters, limiterZone } from "./openwaters.ts";
import type { ReglagesVeille } from "./veille.ts";

const API_AVIONS = process.env.ADSB_API_URL ?? "https://api.adsb.lol";
const API_BATEAUX = process.env.AIS_API_URL ?? "https://ais.openwaters.io";
const DELAI_MAX_MS = 8_000;

async function lireJSON(adresse: string) {
  const reponse = await fetch(adresse, { signal: AbortSignal.timeout(DELAI_MAX_MS), cache: "no-store" });
  if (!reponse.ok) throw new Error(`${adresse} a répondu ${reponse.status}`);
  return reponse.json();
}

/** Les avions autour du lieu (adsb.lol travaille en milles nautiques). */
export async function avionsAutour(r: ReglagesVeille): Promise<Avion[]> {
  if (process.env.ADSB_DEMO === "1") return convertirAvions(avionsExemple());
  const milles = Math.min(250, Math.ceil(r.rayonKm / 1.852) + 1);
  const donnees = await lireJSON(`${API_AVIONS}/v2/lat/${r.latitude.toFixed(3)}/lon/${r.longitude.toFixed(3)}/dist/${milles}`);
  return convertirAvions(donnees);
}

/** Les bateaux dans un carré qui contient le cercle du lieu. */
export async function bateauxAutour(r: ReglagesVeille): Promise<Bateau[]> {
  const dLat = r.rayonKm / 111;
  const dLon = dLat / Math.cos((r.latitude * Math.PI) / 180);
  const zone = limiterZone({
    latMin: Math.max(-90, r.latitude - dLat), latMax: Math.min(90, r.latitude + dLat),
    lonMin: Math.max(-180, r.longitude - dLon), lonMax: Math.min(180, r.longitude + dLon),
  });
  if (process.env.AIS_DEMO === "1") return bateauxDansZone(bateauxExemple(), zone, Infinity);
  const a = (n: number) => n.toFixed(2);
  const donnees = await lireJSON(`${API_BATEAUX}/v1/vessels?bbox=${a(zone.latMin)},${a(zone.lonMin)},${a(zone.latMax)},${a(zone.lonMax)}`);
  return convertirOpenWaters(donnees);
}
