// Route serveur : /api/lancements → les prochains lancements de fusées (et celui
// en cours). Source : Launch Library 2 de The Space Devs (gratuit, 15 demandes
// par heure sans clé) : on garde la réponse 30 minutes.
import { NextResponse } from "next/server";
import { convertirLancements, type Lancement } from "@/lib/espace.ts";

export const dynamic = "force-dynamic";

const CACHE_MS = 30 * 60_000;
let cache: { date: number; lancements: Lancement[] } | null = null;

export async function GET() {
  if (process.env.ADSB_DEMO === "1") {
    const { lancementsExemple } = await import("@/lib/exemple-espace.ts");
    return NextResponse.json({ lancements: convertirLancements(lancementsExemple()) });
  }
  if (cache && Date.now() - cache.date < CACHE_MS) return NextResponse.json({ lancements: cache.lancements });
  try {
    const r = await fetch("https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=10&mode=normal", {
      signal: AbortSignal.timeout(12_000), cache: "no-store",
      headers: { "User-Agent": "Vigie/1.0 (+https://github.com/timgo211/vigie)" },
    });
    if (!r.ok) throw new Error(`Launch Library a répondu ${r.status}`);
    cache = { date: Date.now(), lancements: convertirLancements(await r.json()) };
    return NextResponse.json({ lancements: cache.lancements });
  } catch (e) {
    console.error("Launch Library :", e);
    if (cache) return NextResponse.json({ lancements: cache.lancements });
    return NextResponse.json({ erreur: "Lancements indisponibles." }, { status: 502 });
  }
}
