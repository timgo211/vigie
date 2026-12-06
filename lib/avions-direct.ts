// Côté téléphone : charger les avions DIRECTEMENT chez adsb.fi, avec l'adresse
// du téléphone. Le serveur gratuit (Render) partage son adresse avec d'autres
// sites : il atteint vite la limite d'adsb.fi (1 demande par seconde) et
// d'adsb.lol (500 par jour). Le téléphone, lui, a sa propre limite.
// Si le service refuse l'appel direct (navigateur qui bloque, panne, limite),
// on passe par le serveur comme avant.
import { convertirAvions, type Avion, type AvionBrut } from "./avions.ts";

const ADSBFI = "https://opendata.adsb.fi/api";
/** Après un refus (blocage du navigateur), on ne réessaie pas l'appel direct avant 10 min. */
const PAUSE_REFUS_MS = 10 * 60_000;
let directEnPauseJusqua = 0;
let dernierAppelDirect = 0;

/** Arrondis identiques à ceux du serveur (les réponses se ressemblent). */
function parametres(lat: number, lon: number, distNm: number) {
  return { la: lat.toFixed(1), lo: lon.toFixed(1), dist: Math.min(250, Math.max(1, Math.ceil(distNm / 10) * 10)) };
}

async function direct(lat: number, lon: number, distNm: number): Promise<Avion[]> {
  const { la, lo, dist } = parametres(lat, lon, distNm);
  const r = await fetch(`${ADSBFI}/v3/lat/${la}/lon/${lo}/dist/${dist}`, { signal: AbortSignal.timeout(6_000), cache: "no-store" });
  if (!r.ok) throw new Error(`adsb.fi ${r.status}`);
  const json = (await r.json()) as { ac?: AvionBrut[]; aircraft?: AvionBrut[] };
  return convertirAvions({ ac: json.ac ?? json.aircraft ?? [] });
}

/** Les avions autour d'un point : en direct si possible, sinon par le serveur. */
export async function chargerAvions(lat: number, lon: number, distNm: number): Promise<{ avions: Avion[]; source: "direct" | "serveur" }> {
  // Au plus une demande directe par seconde (règle d'adsb.fi).
  if (Date.now() >= directEnPauseJusqua && Date.now() - dernierAppelDirect >= 1_000) {
    dernierAppelDirect = Date.now();
    try {
      return { avions: await direct(lat, lon, distNm), source: "direct" };
    } catch {
      directEnPauseJusqua = Date.now() + PAUSE_REFUS_MS;
    }
  }
  const r = await fetch(`/api/aircraft?lat=${lat}&lon=${lon}&dist=${distNm}`);
  const d = await r.json();
  if (!r.ok) throw new Error(d.erreur || "Erreur de chargement.");
  return { avions: d.avions, source: "serveur" };
}
