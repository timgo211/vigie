// Route serveur : /api/aircraft
//
// Deux usages :
//   /api/aircraft?lat=48.85&lon=2.35&dist=100  → les avions autour d'un point
//   /api/aircraft?callsign=AFR1234             → chercher un vol par indicatif
//
// Le navigateur n'appelle jamais adsb.lol directement : il passe par ici.
// Cela permet de garder les réponses en cache quelques secondes, pour ne pas
// envoyer trop de requêtes à adsb.lol quand plusieurs personnes regardent
// la même zone.

import { NextResponse } from "next/server";
import { convertirAvions, nettoyerIndicatif, type AvionBrut } from "@/lib/avions.ts";
import { avionsExemple } from "@/lib/exemple.ts";

// Cette route doit s'exécuter à chaque appel (pas de page figée au build).
export const dynamic = "force-dynamic";

/** Durée pendant laquelle on réutilise une réponse d'adsb.lol (en millisecondes). */
const DUREE_CACHE_MS = 5_000;
/** adsb.lol accepte au maximum 250 milles nautiques autour d'un point. */
const DIST_MAX_NM = 250;
/** Au-delà de ce délai, on considère qu'adsb.lol ne répond pas. */
const DELAI_MAX_MS = 8_000;

const API = process.env.ADSB_API_URL ?? "https://api.adsb.lol";
const MODE_DEMO = process.env.ADSB_DEMO === "1";

// Petit cache en mémoire : adresse adsb.lol → réponse et date.
const cache = new Map<string, { date: number; donnees: unknown }>();

async function appelerAdsb(chemin: string): Promise<{ ac?: AvionBrut[] }> {
  if (MODE_DEMO) return donneesDemo(chemin);

  const enCache = cache.get(chemin);
  if (enCache && Date.now() - enCache.date < DUREE_CACHE_MS) {
    return enCache.donnees as { ac?: AvionBrut[] };
  }

  const reponse = await fetch(`${API}${chemin}`, {
    signal: AbortSignal.timeout(DELAI_MAX_MS),
    cache: "no-store",
  });
  if (!reponse.ok) throw new Error(`adsb.lol a répondu ${reponse.status}`);
  const donnees = await reponse.json();

  cache.set(chemin, { date: Date.now(), donnees });
  // On évite que le cache grossisse sans fin.
  if (cache.size > 500) cache.clear();
  return donnees;
}

/** En mode démo : les avions d'exemple, filtrés si on cherche un indicatif. */
function donneesDemo(chemin: string): { ac: AvionBrut[] } {
  const { ac } = avionsExemple();
  const indicatif = chemin.match(/^\/v2\/callsign\/(.+)$/)?.[1];
  if (!indicatif) return { ac };
  return { ac: ac.filter((a) => (a.flight ?? "").trim() === indicatif) };
}

function erreur(message: string, statut: number) {
  return NextResponse.json({ erreur: message }, { status: statut });
}

export async function GET(requete: Request) {
  const params = new URL(requete.url).searchParams;

  // Construire l'adresse adsb.lol à appeler.
  let chemin: string;
  const callsign = params.get("callsign");

  if (callsign !== null) {
    const indicatif = nettoyerIndicatif(callsign);
    if (!indicatif || indicatif.length > 8) {
      return erreur("Indicatif de vol invalide.", 400);
    }
    chemin = `/v2/callsign/${indicatif}`;
  } else {
    const lat = Number(params.get("lat"));
    const lon = Number(params.get("lon"));
    const dist = Number(params.get("dist") ?? 100);
    const valide =
      params.has("lat") && params.has("lon") &&
      Number.isFinite(lat) && Number.isFinite(lon) && Number.isFinite(dist) &&
      Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && dist > 0;
    if (!valide) return erreur("Paramètres lat, lon ou dist invalides.", 400);

    // On arrondit (environ 10 km et 10 milles) pour que deux personnes qui
    // regardent presque la même zone partagent la même réponse en cache.
    const latArrondie = lat.toFixed(1);
    const lonArrondie = lon.toFixed(1);
    const distArrondie = Math.min(DIST_MAX_NM, Math.ceil(dist / 10) * 10);
    chemin = `/v2/lat/${latArrondie}/lon/${lonArrondie}/dist/${distArrondie}`;
  }

  try {
    const donnees = await appelerAdsb(chemin);
    return NextResponse.json({ avions: convertirAvions(donnees) });
  } catch (e) {
    console.error("Erreur adsb.lol :", e);
    return erreur("Les données des avions sont momentanément indisponibles.", 502);
  }
}
