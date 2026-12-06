// Route serveur : /api/vol?hex=39bc43&indicatif=AFR1234
// Renvoie les détails d'un avion (compagnie, départ, arrivée, photo…)
// et le trajet déjà parcouru depuis le décollage.
import { NextResponse } from "next/server";
import { nettoyerIndicatif } from "@/lib/avions.ts";
import { convertirAdsbdb, convertirTrace, type InfosVol } from "@/lib/vol.ts";

export const dynamic = "force-dynamic";

const API_ADSBDB = process.env.ADSBDB_API_URL ?? "https://api.adsbdb.com";
const API_TRACES = process.env.ADSB_TRACES_URL ?? "https://adsb.lol";
const MODE_DEMO = process.env.ADSB_DEMO === "1";
const DELAI_MAX_MS = 8_000;
/** Les infos d'un vol changent rarement : on les garde 1 heure. */
const CACHE_INFOS_MS = 60 * 60_000;
/** Le trajet s'allonge : on le garde 20 secondes. */
const CACHE_TRACE_MS = 20_000;

const cacheInfos = new Map<string, { date: number; infos: InfosVol }>();
const cacheTrace = new Map<string, { date: number; trace: [number, number][] }>();

async function lireJSON(adresse: string) {
  const reponse = await fetch(adresse, { signal: AbortSignal.timeout(DELAI_MAX_MS), cache: "no-store" });
  // adsbdb répond 404 quand il ne connaît pas l'avion : ce n'est pas une panne.
  if (reponse.status === 404) return null;
  if (!reponse.ok) throw new Error(`${adresse} a répondu ${reponse.status}`);
  return reponse.json();
}

async function infosDuVol(hex: string, indicatif: string): Promise<InfosVol> {
  const cle = `${hex}/${indicatif}`;
  const enCache = cacheInfos.get(cle);
  if (enCache && Date.now() - enCache.date < CACHE_INFOS_MS) return enCache.infos;
  const suite = indicatif ? `?callsign=${indicatif}` : "";
  let infos = convertirAdsbdb(await lireJSON(`${API_ADSBDB}/v0/aircraft/${hex}${suite}`));
  // Avion inconnu d'adsbdb : on essaie au moins la route avec l'indicatif seul.
  if (!infos.depart && indicatif) {
    const route = convertirAdsbdb(await lireJSON(`${API_ADSBDB}/v0/callsign/${indicatif}`));
    infos = { ...infos, compagnie: route.compagnie, depart: route.depart, arrivee: route.arrivee };
  }
  cacheInfos.set(cle, { date: Date.now(), infos });
  if (cacheInfos.size > 500) cacheInfos.clear();
  return infos;
}

async function trajetFait(hex: string): Promise<[number, number][]> {
  const enCache = cacheTrace.get(hex);
  if (enCache && Date.now() - enCache.date < CACHE_TRACE_MS) return enCache.trace;
  // Les traces sont rangées par les 2 derniers caractères du code de l'avion.
  const trace = convertirTrace(await lireJSON(`${API_TRACES}/data/traces/${hex.slice(-2)}/trace_full_${hex}.json`));
  cacheTrace.set(hex, { date: Date.now(), trace });
  if (cacheTrace.size > 500) cacheTrace.clear();
  return trace;
}

export async function GET(requete: Request) {
  const params = new URL(requete.url).searchParams;
  const hex = (params.get("hex") ?? "").toLowerCase();
  const indicatif = nettoyerIndicatif(params.get("indicatif") ?? "");
  if (!/^~?[0-9a-f]{6}$/.test(hex) || indicatif.length > 8) {
    return NextResponse.json({ erreur: "Paramètres invalides." }, { status: 400 });
  }
  if (MODE_DEMO) {
    const { volExemple } = await import("@/lib/exemple-vol.ts");
    return NextResponse.json(volExemple(hex));
  }
  // Chaque partie peut échouer seule : on renvoie ce qu'on a.
  const [infos, trace] = await Promise.all([
    infosDuVol(hex, indicatif).catch((e) => { console.error("adsbdb :", e); return null; }),
    trajetFait(hex).catch((e) => { console.error("Trace :", e); return []; }),
  ]);
  return NextResponse.json({ infos, trace });
}
