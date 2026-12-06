// Route serveur : /api/satellites?groupe=stations (ou visual, gnss)
// Les éléments orbitaux des satellites, au format JSON, depuis CelesTrak (gratuit).
// CelesTrak demande de ne pas retélécharger le même groupe plus d'une fois toutes
// les 2 heures : on garde chaque groupe 6 heures. Le calcul des positions se fait
// dans le téléphone (satellite.js), pas ici.
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Groupes proposés : stations habitées, 100 plus brillants, GPS/Galileo… */
const GROUPES: Record<string, string> = { stations: "stations", visual: "visual", gnss: "gnss" };
const CACHE_MS = 6 * 3_600_000;
const cache = new Map<string, { date: number; elements: unknown[] }>();

export async function GET(requete: Request) {
  const groupe = new URL(requete.url).searchParams.get("groupe") ?? "stations";
  if (!GROUPES[groupe]) return NextResponse.json({ erreur: "Groupe inconnu." }, { status: 400 });
  if (process.env.ADSB_DEMO === "1") {
    const { satellitesExemple } = await import("@/lib/exemple-espace.ts");
    return NextResponse.json({ elements: groupe === "stations" ? satellitesExemple() : [] });
  }
  const enCache = cache.get(groupe);
  if (enCache && Date.now() - enCache.date < CACHE_MS) return NextResponse.json({ elements: enCache.elements });
  try {
    const r = await fetch(`https://celestrak.org/NORAD/elements/gp.php?GROUP=${GROUPES[groupe]}&FORMAT=json`, {
      signal: AbortSignal.timeout(15_000), cache: "no-store",
      headers: { "User-Agent": "Vigie/1.0 (+https://github.com/timgo211/vigie)" },
    });
    if (!r.ok) throw new Error(`CelesTrak a répondu ${r.status}`);
    const elements = await r.json();
    if (!Array.isArray(elements)) throw new Error("Réponse CelesTrak inattendue");
    cache.set(groupe, { date: Date.now(), elements });
    return NextResponse.json({ elements });
  } catch (e) {
    console.error("CelesTrak :", e);
    // En panne : on renvoie l'ancienne version si on l'a (les orbites changent peu en un jour).
    if (enCache) return NextResponse.json({ elements: enCache.elements });
    return NextResponse.json({ erreur: "Satellites indisponibles." }, { status: 502 });
  }
}
