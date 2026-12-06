// Route serveur : /api/vol?hex=3965ab&indicatif=AFR651
// Renvoie les détails d'un avion : compagnie, départ, arrivée, modèle,
// propriétaire, photo (source : adsbdb.com, gratuit).
// Le trajet déjà fait est construit dans l'appli, à partir des positions
// reçues pendant qu'on regarde la carte (voir components/Carte.tsx).
import { NextResponse } from "next/server";
import { nettoyerIndicatif } from "@/lib/avions.ts";
import { convertirAdsbdb, type InfosVol } from "@/lib/vol.ts";

export const dynamic = "force-dynamic";

const API_ADSBDB = process.env.ADSBDB_API_URL ?? "https://api.adsbdb.com";
const MODE_DEMO = process.env.ADSB_DEMO === "1";
const DELAI_MAX_MS = 8_000;
/** Les infos d'un vol changent rarement : on les garde 1 heure. */
const CACHE_INFOS_MS = 60 * 60_000;

const cacheInfos = new Map<string, { date: number; infos: InfosVol }>();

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

export async function GET(requete: Request) {
  const params = new URL(requete.url).searchParams;
  const hex = (params.get("hex") ?? "").toLowerCase();
  const indicatif = nettoyerIndicatif(params.get("indicatif") ?? "");
  if (!/^~?[0-9a-f]{6}$/.test(hex) || indicatif.length > 8) {
    return NextResponse.json({ erreur: "Paramètres invalides." }, { status: 400 });
  }
  if (MODE_DEMO) {
    const { volExemple } = await import("@/lib/exemple-vol.ts");
    return NextResponse.json({ infos: volExemple() });
  }
  try {
    return NextResponse.json({ infos: await infosDuVol(hex, indicatif) });
  } catch (e) {
    console.error("adsbdb :", e);
    return NextResponse.json({ erreur: "Détails du vol indisponibles." }, { status: 502 });
  }
}
