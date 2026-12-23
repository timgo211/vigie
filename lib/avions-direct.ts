// Côté téléphone : dans l'appli Android, charger les avions DIRECTEMENT chez les
// services, avec l'adresse du téléphone. Le serveur gratuit (Render) partage son
// adresse avec d'autres sites : il atteint vite leur limite. Le téléphone a la sienne.
//
// L'appel passe par Android (CapacitorHttp) : adsb.fi et adsb.lol n'autorisent pas les
// pages web à lire leurs réponses (pas d'en-tête CORS), donc un fetch() échoue toujours.
// Sur le site web, ou si les services refusent, on passe par le serveur.
import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { convertirAvions, type Avion, type AvionBrut } from "./avions.ts";
import { chargerJSON } from "./charger.ts";

const SERVICES: { nom: string; base: string }[] = [
  { nom: "adsb.fi", base: "https://opendata.adsb.fi/api/v3" },
  { nom: "adsb.lol", base: "https://api.adsb.lol/v2" },
];

/** Limite atteinte, panne ou réseau coupé : on laisse le service tranquille 1 min. */
const PAUSE_MS = 60_000;
/** Au plus une demande par seconde et par service (règle d'adsb.fi). */
const ECART_MS = 1_100;
const DELAI_MS = 6_000;

const enPauseJusqua = new Map<string, number>();
const prochainAppel = new Map<string, number>();
const enPause = (nom: string) => Date.now() < (enPauseJusqua.get(nom) ?? 0);

/** Attend son tour : les appels d'un même service sont espacés d'au moins 1,1 s. */
async function attendreSonTour(nom: string): Promise<void> {
  const quand = Math.max(Date.now(), prochainAppel.get(nom) ?? 0);
  prochainAppel.set(nom, quand + ECART_MS);
  if (quand > Date.now()) await new Promise((r) => setTimeout(r, quand - Date.now()));
}

/** Un appel fait par Android, hors du navigateur. */
type Lecteur = (url: string) => Promise<{ status: number; data: unknown }>;
const lireParAndroid: Lecteur = (url) => CapacitorHttp.get({
  url, responseType: "json", connectTimeout: DELAI_MS, readTimeout: DELAI_MS,
  headers: { "User-Agent": "Vigie/1.0 (+https://github.com/timgo211/vigie)" },
});

/**
 * Les avions autour d'un point : en direct dans l'appli Android, sinon par le serveur.
 * `lire` : l'appel natif, ou null sur le site web (paramètre pour les tests).
 */
export async function chargerAvions(
  lat: number, lon: number, distNm: number,
  lire: Lecteur | null = Capacitor.isNativePlatform() ? lireParAndroid : null,
): Promise<{ avions: Avion[]; source: "direct" | "serveur" }> {
  const dist = Math.min(250, Math.max(1, Math.ceil(distNm / 10) * 10));
  for (const { nom, base } of lire ? SERVICES : []) {
    if (enPause(nom)) continue;
    await attendreSonTour(nom);
    if (enPause(nom)) continue; // refusé entre-temps par un appel parti juste avant
    try {
      const r = await lire!(`${base}/lat/${lat.toFixed(1)}/lon/${lon.toFixed(1)}/dist/${dist}`);
      if (r.status !== 200) throw new Error(`réponse ${r.status}`);
      const corps = (typeof r.data === "string" ? JSON.parse(r.data) : r.data) as { ac?: AvionBrut[]; aircraft?: AvionBrut[] } | null;
      const ac = corps?.ac ?? corps?.aircraft;
      if (!Array.isArray(ac)) throw new Error("réponse illisible");
      return { avions: convertirAvions({ ac }), source: "direct" };
    } catch {
      enPauseJusqua.set(nom, Date.now() + PAUSE_MS);
    }
  }
  const d = await chargerJSON(`/api/aircraft?lat=${lat}&lon=${lon}&dist=${distNm}`);
  return { avions: d.avions, source: "serveur" };
}
