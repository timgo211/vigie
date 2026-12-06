// Route serveur : /api/metar?icao=LFML → la météo officielle de l'aéroport.
// Source : aviationweather.gov (gratuit, sans clé). Cache 5 minutes.
import { NextResponse } from "next/server";
import { noterSource } from "@/lib/etat-sources.ts";
import { convertirMetar, type Metar } from "@/lib/metar.ts";

export const dynamic = "force-dynamic";

const CACHE_MS = 5 * 60_000;
const cache = new Map<string, { date: number; metar: Metar | null }>();

export async function GET(requete: Request) {
  const icao = (new URL(requete.url).searchParams.get("icao") ?? "").toUpperCase();
  if (!/^[A-Z0-9]{4}$/.test(icao)) return NextResponse.json({ erreur: "Code OACI invalide." }, { status: 400 });
  if (process.env.ADSB_DEMO === "1") {
    const { metarExemple } = await import("@/lib/exemple-sources.ts");
    return NextResponse.json({ metar: convertirMetar(metarExemple(icao)) });
  }
  const enCache = cache.get(icao);
  if (enCache && Date.now() - enCache.date < CACHE_MS) return NextResponse.json({ metar: enCache.metar });
  try {
    const r = await fetch(`https://aviationweather.gov/api/data/metar?ids=${icao}&format=json`, {
      signal: AbortSignal.timeout(8_000), cache: "no-store",
      headers: { "User-Agent": "Vigie/1.0 (+https://github.com/timgo211/vigie)" },
    });
    // 204 = pas de METAR pour cet aéroport (petits terrains).
    const metar = r.status === 204 ? null : r.ok ? convertirMetar(await r.json()) : null;
    if (!r.ok && r.status !== 204) throw new Error(`aviationweather a répondu ${r.status}`);
    cache.set(icao, { date: Date.now(), metar });
    if (cache.size > 500) cache.clear();
    noterSource("metar", true);
    return NextResponse.json({ metar });
  } catch (e) {
    noterSource("metar", false, e instanceof Error ? e.message : String(e));
    console.error("METAR :", e);
    return NextResponse.json({ erreur: "Météo de l'aéroport indisponible." }, { status: 502 });
  }
}
