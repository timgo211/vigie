// /api/meteo-espace : indice Kp (activité magnétique) et carte des aurores.
// Source : NOAA SWPC (domaine public). Cache 10 minutes (Ovation change toutes les 5 min).
import { NextResponse } from "next/server";
import { noterSource } from "@/lib/etat-sources.ts";
import { kpActuel, kpMaxPrevu, lireAurores, type MeteoEspace } from "@/lib/meteo-espace.ts";

export const dynamic = "force-dynamic";

const SWPC = "https://services.swpc.noaa.gov";
const CACHE_MS = 10 * 60_000;
let cache: { date: number; meteo: MeteoEspace } | null = null;

async function lire(chemin: string): Promise<unknown> {
  const r = await fetch(`${SWPC}${chemin}`, { signal: AbortSignal.timeout(15_000), cache: "no-store" });
  if (!r.ok) throw new Error(`NOAA a répondu ${r.status}`);
  return r.json();
}

export async function GET() {
  let brut: [unknown, unknown, unknown];
  if (process.env.ADSB_DEMO === "1") {
    const ex = await import("@/lib/exemple-meteo-espace.ts");
    brut = [ex.kpExemple(), ex.prevuExemple(), ex.auroresExemple()];
  } else {
    if (cache && Date.now() - cache.date < CACHE_MS) return NextResponse.json(cache.meteo);
    try {
      brut = await Promise.all([
        lire("/json/planetary_k_index_1m.json"),
        lire("/products/noaa-planetary-k-index-forecast.json").catch(() => null),
        lire("/json/ovation_aurora_latest.json").catch(() => null),
      ]);
      noterSource("meteo-espace", true);
    } catch (e) {
      noterSource("meteo-espace", false, e instanceof Error ? e.message : String(e));
      if (cache) return NextResponse.json(cache.meteo);
      return NextResponse.json({ erreur: "Météo de l'espace indisponible." }, { status: 502 });
    }
  }
  const kp = kpActuel(brut[0]);
  const aurores = lireAurores(brut[2]);
  const meteo: MeteoEspace = { kp: kp.kp, kpDate: kp.date, kpMax24h: kpMaxPrevu(brut[1], Date.now()), aurores: aurores.points, auroresDate: aurores.date };
  if (process.env.ADSB_DEMO !== "1") cache = { date: Date.now(), meteo };
  return NextResponse.json(meteo);
}
