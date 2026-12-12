// Route serveur : /api/vol?hex=3965ab&indicatif=AFR651
// Renvoie les détails d'un avion : compagnie, départ, arrivée, modèle,
// propriétaire, photo (source : adsbdb.com, gratuit).
// Le trajet déjà fait est construit dans l'appli, à partir des positions
// reçues pendant qu'on regarde la carte (voir components/Carte.tsx).
import { NextResponse } from "next/server";
import { nettoyerIndicatif } from "@/lib/avions.ts";
import { convertirAdsbdb, routeCoherente, type Aeroport, type InfosVol } from "@/lib/vol.ts";
import { convertirAeroportHexdb, convertirPlanespotters, convertirRouteHexdb, convertirRouteset } from "@/lib/vol-plus.ts";

export const dynamic = "force-dynamic";

const API_ADSBDB = process.env.ADSBDB_API_URL ?? "https://api.adsbdb.com";
const MODE_DEMO = process.env.ADSB_DEMO === "1";
const DELAI_MAX_MS = 8_000;
/** Les infos d'un vol changent rarement : on les garde 1 heure. */
const CACHE_INFOS_MS = 60 * 60_000;
/** Sans route trouvée (source en panne ?), on réessaie plus tôt. */
const CACHE_SANS_ROUTE_MS = 10 * 60_000;
const API_HEXDB = "https://hexdb.io/api/v1";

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

/** Réponse brute de la base de routes d'adsb.lol (null si en panne). */
async function routesetAdsbLol(indicatif: string, lat: number, lon: number): Promise<unknown> {
  try {
    const r = await fetch("https://api.adsb.lol/api/0/routeset", {
      method: "POST", signal: AbortSignal.timeout(5_000), cache: "no-store",
      headers: { "Content-Type": "application/json", "User-Agent": AGENT },
      body: JSON.stringify({ planes: [{ callsign: indicatif, lat, lng: lon }] }),
    });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

async function lireHexdb(chemin: string): Promise<unknown> {
  try {
    const r = await fetch(`${API_HEXDB}${chemin}`, { signal: AbortSignal.timeout(5_000), cache: "no-store", headers: { "User-Agent": AGENT } });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

/** Route d'après hexdb.io : codes OACI des aéroports, puis leurs détails (null si inconnue). */
async function routeHexdb(indicatif: string) {
  const codes = convertirRouteHexdb(await lireHexdb(`/route/icao/${encodeURIComponent(indicatif)}`));
  if (!codes) return null;
  const [depart, arrivee] = await Promise.all([codes.depart, codes.arrivee].map(async (c) => convertirAeroportHexdb(await lireHexdb(`/airport/icao/${c}`))));
  return depart && arrivee ? { depart, arrivee } : null;
}

async function lireJSON(adresse: string) {
  const reponse = await fetch(adresse, { signal: AbortSignal.timeout(DELAI_MAX_MS), cache: "no-store" });
  // adsbdb répond 404 quand il ne connaît pas l'avion : ce n'est pas une panne.
  if (reponse.status === 404) return null;
  if (!reponse.ok) throw new Error(`${adresse} a répondu ${reponse.status}`);
  return reponse.json();
}

type Position = { lat: number; lon: number; cap: number | null };

async function infosDuVol(hex: string, indicatif: string, position: Position | null): Promise<InfosVol> {
  const cle = `${hex}/${indicatif}`;
  const enCache = cacheInfos.get(cle);
  if (enCache && Date.now() - enCache.date < (enCache.infos.depart ? CACHE_INFOS_MS : CACHE_SANS_ROUTE_MS)) return enCache.infos;
  const suite = indicatif ? `?callsign=${indicatif}` : "";
  // adsbdb en panne : on garde la photo et on cherche la route ailleurs.
  const [brut, photo] = await Promise.all([
    lireJSON(`${API_ADSBDB}/v0/aircraft/${hex}${suite}`).catch((e) => { console.error("adsbdb :", e); return null; }),
    photoPlanespotters(hex),
  ]);
  let infos = convertirAdsbdb(brut);
  infos = { ...infos, sourcePhoto: infos.miniature ? "airport-data" : null, sourceRoute: infos.depart ? "adsbdb" : null };
  // Planespotters en priorité (photos plus récentes), avec le crédit du photographe.
  if (photo) infos = { ...infos, photo: photo.lien, miniature: photo.miniature, photographe: photo.photographe, sourcePhoto: "planespotters" };
  // Une base peut donner une route périmée (ACA802 annoncé Montréal → Bruxelles alors
  // qu'il volait vers l'est au-dessus du Jura) : on la vérifie avec la position et le
  // cap de l'avion, et si elle ne colle pas on demande aux autres sources.
  const colle = (r: { depart: Aeroport | null; arrivee: Aeroport | null }) =>
    !position || routeCoherente({ latitude: position.lat, longitude: position.lon, cap: position.cap }, r.depart, r.arrivee);
  let douteuse: Pick<InfosVol, "depart" | "arrivee" | "sourceRoute"> | null = null;
  const garder = (r: { depart: Aeroport | null; arrivee: Aeroport | null }, source: NonNullable<InfosVol["sourceRoute"]>) => {
    if (!r.depart) return;
    if (colle(r)) infos = { ...infos, depart: r.depart, arrivee: r.arrivee, sourceRoute: source };
    else douteuse ??= { depart: r.depart, arrivee: r.arrivee, sourceRoute: source };
  };
  if (infos.depart && !colle(infos)) {
    douteuse = { depart: infos.depart, arrivee: infos.arrivee, sourceRoute: infos.sourceRoute };
    infos = { ...infos, depart: null, arrivee: null, sourceRoute: null };
  }
  // Avion connu sans route, ou inconnu d'adsbdb : on essaie la route avec l'indicatif seul.
  if (!infos.depart && !douteuse && indicatif) {
    try {
      const route = convertirAdsbdb(await lireJSON(`${API_ADSBDB}/v0/callsign/${indicatif}`));
      if (!infos.compagnie) infos = { ...infos, compagnie: route.compagnie };
      garder(route, "adsbdb");
    } catch { /* adsbdb en panne pour la route : on passe aux secours. */ }
  }
  // Secours 1 : la base d'adsb.lol (vérifiée avec la position de l'avion).
  const routeset = !infos.depart && indicatif && position ? await routesetAdsbLol(indicatif, position.lat, position.lon) : null;
  const routeLol = convertirRouteset(routeset);
  if (!infos.depart && routeLol) garder(routeLol, "adsb.lol");
  // Secours 2 : hexdb.io.
  if (!infos.depart && indicatif) {
    const route = await routeHexdb(indicatif);
    if (route) garder(route, "hexdb");
  }
  // Dernier recours : la route d'adsb.lol jugée peu plausible par adsb.lol.
  const routeLolDouteuse = convertirRouteset(routeset, true);
  if (!infos.depart && routeLolDouteuse) garder(routeLolDouteuse, "adsb.lol");
  // Rien de mieux : on renvoie la route douteuse, l'appli explique pourquoi elle ne l'affiche pas.
  if (!infos.depart && douteuse) infos = { ...infos, ...(douteuse as NonNullable<typeof douteuse>) };
  cacheInfos.set(cle, { date: Date.now(), infos });
  if (cacheInfos.size > 500) cacheInfos.clear();
  return infos;
}

export async function GET(requete: Request) {
  const params = new URL(requete.url).searchParams;
  const hex = (params.get("hex") ?? "").toLowerCase();
  const indicatif = nettoyerIndicatif(params.get("indicatif") ?? "");
  const lat = Number(params.get("lat")), lon = Number(params.get("lon")), cap = Number(params.get("cap"));
  const position = params.has("lat") && Number.isFinite(lat) && Number.isFinite(lon)
    ? { lat, lon, cap: params.has("cap") && Number.isFinite(cap) ? cap : null } : null;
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
