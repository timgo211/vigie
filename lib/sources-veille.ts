// Côté serveur : charger avions, bateaux et trains autour du lieu surveillé.
import { convertirAvions, type Avion } from "./avions.ts";
import { avionsAutourDe } from "./sources-avions.ts";
import { bateauxDansZone, type Bateau } from "./bateaux.ts";
import { avionsExemple } from "./exemple.ts";
import { bateauxExemple } from "./exemple-bateaux.ts";
import { convertirOpenWaters, limiterZone } from "./openwaters.ts";
import type { ReglagesVeille } from "./veille.ts";
import { segmentsDansZone } from "./sources-trains-monde.ts";
import { trainsMaintenant, type Train } from "./trains-monde.ts";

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
  const milles = Math.ceil(r.rayonKm / 1.852) + 1;
  return convertirAvions(await avionsAutourDe(r.latitude, r.longitude, milles));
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

/** Les trains en mouvement (position estimée) dans un carré autour du lieu. */
export async function trainsAutour(r: ReglagesVeille): Promise<Train[]> {
  const dLat = r.rayonKm / 111;
  const dLon = dLat / Math.cos((r.latitude * Math.PI) / 180);
  const zone = {
    latMin: Math.max(-90, r.latitude - dLat), latMax: Math.min(90, r.latitude + dLat),
    lonMin: Math.max(-180, r.longitude - dLon), lonMax: Math.min(180, r.longitude + dLon),
  };
  // Zoom à peu près équivalent à ce que montrerait la carte pour ce rayon.
  const zoom = r.rayonKm <= 25 ? 10 : r.rayonKm <= 50 ? 9 : 8;
  // Les transports urbains (bus, tram, métro) ne déclenchent jamais d'alerte : trop nombreux.
  return trainsMaintenant((await segmentsDansZone(zone, zoom)).filter((s) => !s.urbain), Date.now());
}
