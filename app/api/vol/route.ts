// Route serveur : /api/vol?hex=3965ab&indicatif=AFR651
// Renvoie les détails d'un avion : compagnie, départ, arrivée, modèle,
// propriétaire, photo (source : adsbdb.com, gratuit).
// Le trajet déjà fait est construit dans l'appli, à partir des positions
// reçues pendant qu'on regarde la carte (voir components/Carte.tsx).
import { NextResponse } from "next/server";
import { nettoyerIndicatif } from "@/lib/avions.ts";
import { convertirAdsbdb, type InfosVol } from "@/lib/vol.ts";
import { convertirPlanespotters, convertirRouteset } from "@/lib/vol-plus.ts";

export const dynamic = "force-dynamic";

const API_ADSBDB = process.env.ADSBDB_API_URL ?? "https://api.adsbdb.com";
const MODE_DEMO = process.env.ADSB_DEMO === "1";
const DELAI_MAX_MS = 8_000;
/** Les infos d'un vol changent rarement : on les garde 1 heure. */
const CACHE_INFOS_MS = 60 * 60_000;

const cacheInfos = new Map<string, { date: number; infos: InfosVol }>();
const AGENT = "Vigie/1.0 (+https://github.com/timgo211/vigie)";

/** Photo Planespotters (null si aucune ou en cas de panne : on garde celle d'adsbdb). */
async function photoPlanespotters(hex: string) {
  try {
    const r = await fetch(`https://api.planespotters.net/pub/photos/hex/${hex.replace("~", "")}`, {
      signal: AbortSignal.timeout(5_000), cache: "no-store", headers: { "User-Agent": AGENT },
    });
    return r.ok ? convertirPlanespotters(await r.json()) : null;
  } catch { return null; }
}

/** Route d'après la base d'adsb.lol (null si inconnue, peu plausible, ou en panne). */
async function routeAdsbLol(indicatif: string, lat: number, lon: number) {
  try {
    const r = await fetch("https://api.adsb.lol/api/0/routeset", {
      method: "POST", signal: AbortSignal.timeout(5_000), cache: "no-store",
      headers: { "Content-Type": "application/json", "User-Agent": AGENT },
      body: JSON.stringify({ planes: [{ callsign: indicatif, lat, lng: lon }] }),
    });
    return r.ok ? convertirRouteset(await r.json()) : null;
  } catch { return null; }
}

async function lireJSON(adresse: string) {
  const reponse = await fetch(adresse, { signal: AbortSignal.timeout(DELAI_MAX_MS), cache: "no-store" });
  // adsbdb répond 404 quand il ne connaît pas l'avion : ce n'est pas une panne.
  if (reponse.status === 404) return null;
  if (!reponse.ok) throw new Error(`${adresse} a répondu ${reponse.status}`);
  return reponse.json();
}

async function infosDuVol(hex: string, indicatif: string, position: { lat: number; lon: number } | null): Promise<InfosVol> {
  const cle = `${hex}/${indicatif}`;
  const enCache = cacheInfos.get(cle);
  if (enCache && Date.now() - enCache.date < CACHE_INFOS_MS) return enCache.infos;
  const suite = indicatif ? `?callsign=${indicatif}` : "";
  const [brut, photo] = await Promise.all([lireJSON(`${API_ADSBDB}/v0/aircraft/${hex}${suite}`), photoPlanespotters(hex)]);
  let infos = convertirAdsbdb(brut);
  infos = { ...infos, sourcePhoto: infos.miniature ? "airport-data" : null, sourceRoute: infos.depart ? "adsbdb" : null };
  // Planespotters en priorité (photos plus récentes), avec le crédit du photographe.
  if (photo) infos = { ...infos, photo: photo.lien, miniature: photo.miniature, photographe: photo.photographe, sourcePhoto: "planespotters" };
  // Avion inconnu d'adsbdb : on essaie au moins la route avec l'indicatif seul.
  if (!infos.depart && indicatif) {
    const route = convertirAdsbdb(await lireJSON(`${API_ADSBDB}/v0/callsign/${indicatif}`));
    infos = { ...infos, compagnie: route.compagnie, depart: route.depart, arrivee: route.arrivee, sourceRoute: route.depart ? "adsbdb" : null };
  }
  // Toujours pas de route : la base d'adsb.lol (vérifiée avec la position de l'avion).
  if (!infos.depart && indicatif && position) {
    const route = await routeAdsbLol(indicatif, position.lat, position.lon);
    if (route) infos = { ...infos, depart: route.depart, arrivee: route.arrivee, sourceRoute: "adsb.lol" };
  }
  cacheInfos.set(cle, { date: Date.now(), infos });
  if (cacheInfos.size > 500) cacheInfos.clear();
  return infos;
}

export async function GET(requete: Request) {
  const params = new URL(requete.url).searchParams;
  const hex = (params.get("hex") ?? "").toLowerCase();
  const indicatif = nettoyerIndicatif(params.get("indicatif") ?? "");
  const lat = Number(params.get("lat")), lon = Number(params.get("lon"));
  const position = params.has("lat") && Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
  if (!/^~?[0-9a-f]{6}$/.test(hex) || indicatif.length > 8) {
    return NextResponse.json({ erreur: "Paramètres invalides." }, { status: 400 });
  }
  if (MODE_DEMO) {
    const { volExemple } = await import("@/lib/exemple-vol.ts");
    return NextResponse.json({ infos: volExemple() });
  }
  try {
    return NextResponse.json({ infos: await infosDuVol(hex, indicatif, position) });
  } catch (e) {
    console.error("adsbdb :", e);
    return NextResponse.json({ erreur: "Détails du vol indisponibles." }, { status: 502 });
  }
}
