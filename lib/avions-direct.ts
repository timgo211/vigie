// Côté téléphone : charger les avions DIRECTEMENT chez les services, avec l'adresse
// du téléphone. Le serveur gratuit (Render) partage son adresse avec d'autres
// sites : il atteint vite leur limite. Le téléphone, lui, a sa propre limite.
//
// Dans l'appli Android, l'appel passe par Android (CapacitorHttp) : le navigateur
// intégré bloque la lecture d'un autre site si celui-ci ne l'autorise pas (CORS).
// Sur le site web, on tente l'appel normal. Si tout est refusé, on passe par le serveur.
import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { convertirAvions, type Avion, type AvionBrut } from "./avions.ts";
import { chargerJSON } from "./charger.ts";

type Service = { nom: string; adresse: (la: string, lo: string, dist: number) => string; web: boolean };
const SERVICES: Service[] = [
  { nom: "adsb.fi", adresse: (la, lo, d) => `https://opendata.adsb.fi/api/v3/lat/${la}/lon/${lo}/dist/${d}`, web: true },
  // Secours, dans l'appli Android seulement.
  { nom: "airplanes.live", adresse: (la, lo, d) => `https://api.airplanes.live/v2/point/${la}/${lo}/${d}`, web: false },
];

/** Navigateur qui bloque l'appel : inutile de réessayer avant 10 min. */
const PAUSE_REFUS_MS = 10 * 60_000;
/** Limite atteinte, panne ou réseau coupé : on réessaie après 1 min. */
const PAUSE_PANNE_MS = 60_000;
/** Au plus une demande par seconde et par service (leur règle). */
const ECART_MS = 1_100;
const DELAI_MS = 6_000;

const enPauseJusqua = new Map<string, number>();
const prochainAppel = new Map<string, number>();

/** Arrondis identiques à ceux du serveur (les réponses se ressemblent). */
function parametres(lat: number, lon: number, distNm: number) {
  return { la: lat.toFixed(1), lo: lon.toFixed(1), dist: Math.min(250, Math.max(1, Math.ceil(distNm / 10) * 10)) };
}

/** Attend son tour : les appels d'un même service sont espacés d'au moins 1,1 s. */
async function attendreSonTour(nom: string): Promise<void> {
  const quand = Math.max(Date.now(), prochainAppel.get(nom) ?? 0);
  prochainAppel.set(nom, quand + ECART_MS);
  if (quand > Date.now()) await new Promise((r) => setTimeout(r, quand - Date.now()));
}

type Corps = { ac?: AvionBrut[]; aircraft?: AvionBrut[] };

async function lire(adresse: string, natif: boolean): Promise<Corps> {
  if (natif) {
    const r = await CapacitorHttp.get({
      url: adresse, responseType: "json", connectTimeout: DELAI_MS, readTimeout: DELAI_MS,
      headers: { "User-Agent": "Vigie/1.0 (+https://github.com/timgo211/vigie)" },
    });
    if (r.status !== 200) throw new Error(`réponse ${r.status}`);
    const corps = typeof r.data === "string" ? JSON.parse(r.data) : r.data;
    if (!Array.isArray(corps?.ac) && !Array.isArray(corps?.aircraft)) throw new Error("réponse illisible");
    return corps;
  }
  const r = await fetch(adresse, { signal: AbortSignal.timeout(DELAI_MS), cache: "no-store" });
  if (!r.ok) throw new Error(`réponse ${r.status}`);
  return (await r.json()) as Corps;
}

/** Les avions autour d'un point : en direct si possible, sinon par le serveur. */
export async function chargerAvions(lat: number, lon: number, distNm: number): Promise<{ avions: Avion[]; source: "direct" | "serveur" }> {
  const natif = Capacitor.isNativePlatform();
  const { la, lo, dist } = parametres(lat, lon, distNm);
  for (const s of SERVICES) {
    if (!natif && !s.web) continue;
    if (Date.now() < (enPauseJusqua.get(s.nom) ?? 0)) continue;
    await attendreSonTour(s.nom);
    // Un appel parti juste avant a pu être refusé entre-temps.
    if (Date.now() < (enPauseJusqua.get(s.nom) ?? 0)) continue;
    try {
      const json = await lire(s.adresse(la, lo, dist), natif);
      return { avions: convertirAvions({ ac: json.ac ?? json.aircraft ?? [] }), source: "direct" };
    } catch (e) {
      // Un TypeError de fetch = le navigateur a bloqué l'appel (ou réseau coupé).
      const refus = !natif && e instanceof TypeError;
      enPauseJusqua.set(s.nom, Date.now() + (refus ? PAUSE_REFUS_MS : PAUSE_PANNE_MS));
    }
  }
  const d = await chargerJSON(`/api/aircraft?lat=${lat}&lon=${lon}&dist=${distNm}`);
  return { avions: d.avions, source: "serveur" };
}
