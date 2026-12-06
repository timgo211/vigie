// Route serveur : /api/bateau?mmsi=227000001
// Renvoie les détails d'un bateau et son trajet réel des 24 dernières heures
// (source : Open Waters, gratuit, sans jeton).
import { NextResponse } from "next/server";
import { convertirDetail, convertirTrace, type InfosNavire, type TraceNavire } from "@/lib/navire.ts";

export const dynamic = "force-dynamic";

const API_BATEAUX = process.env.AIS_API_URL ?? "https://ais.openwaters.io";
const MODE_DEMO = process.env.AIS_DEMO === "1";
const DELAI_MAX_MS = 8_000;
/** On garde les réponses 2 minutes (le bateau avance lentement). */
const CACHE_MS = 2 * 60_000;
const cache = new Map<number, { date: number; infos: InfosNavire; trace: TraceNavire }>();

async function lireJSON(adresse: string) {
  const reponse = await fetch(adresse, { signal: AbortSignal.timeout(DELAI_MAX_MS), cache: "no-store" });
  if (reponse.status === 404) return null;
  if (!reponse.ok) throw new Error(`${adresse} a répondu ${reponse.status}`);
  return reponse.json();
}

export async function GET(requete: Request) {
  const mmsi = Number(new URL(requete.url).searchParams.get("mmsi"));
  if (!Number.isInteger(mmsi) || mmsi < 100_000_000 || mmsi > 999_999_999) {
    return NextResponse.json({ erreur: "Paramètres invalides." }, { status: 400 });
  }
  if (MODE_DEMO) {
    const { navireExemple } = await import("@/lib/exemple-bateaux.ts");
    return NextResponse.json(navireExemple(mmsi));
  }
  const enCache = cache.get(mmsi);
  if (enCache && Date.now() - enCache.date < CACHE_MS) return NextResponse.json(enCache);

  const depuis = new Date(Date.now() - 24 * 3600_000).toISOString();
  // Les deux demandes en même temps ; si le trajet échoue, on garde les détails.
  const [detail, trace] = await Promise.allSettled([
    lireJSON(`${API_BATEAUX}/v1/vessels/${mmsi}`),
    lireJSON(`${API_BATEAUX}/v1/vessels/${mmsi}/track?from=${depuis}&interval=300`),
  ]);
  if (detail.status === "rejected") {
    console.error("Open Waters :", detail.reason);
    return NextResponse.json({ erreur: "Détails du bateau indisponibles." }, { status: 502 });
  }
  const resultat = {
    date: Date.now(),
    infos: convertirDetail(detail.value),
    trace: trace.status === "fulfilled" ? convertirTrace(trace.value) : [],
  };
  cache.set(mmsi, resultat);
  if (cache.size > 300) cache.clear();
  return NextResponse.json(resultat);
}
