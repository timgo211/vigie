// Route serveur : /api/escales?mmsi=227000001 → les escales des 6 derniers mois
// (source : Global Fishing Watch, jeton gratuit GFW_TOKEN sur Netlify).
// Sans jeton : { escales: null } et la fiche n'affiche rien.
import { NextResponse } from "next/server";
import { convertirEscales, idDepuisRecherche, type Escale } from "@/lib/gfw.ts";

export const dynamic = "force-dynamic";

const API = "https://gateway.api.globalfishingwatch.org/v3";
const CACHE_MS = 6 * 3_600_000;
const cache = new Map<number, { date: number; escales: Escale[] }>();

export async function GET(requete: Request) {
  const mmsi = Number(new URL(requete.url).searchParams.get("mmsi"));
  if (!/^\d{9}$/.test(String(mmsi))) return NextResponse.json({ erreur: "MMSI invalide." }, { status: 400 });
  if (process.env.AIS_DEMO === "1") {
    const { escalesExemple } = await import("@/lib/exemple-sources.ts");
    return NextResponse.json({ escales: convertirEscales(escalesExemple()) });
  }
  const jeton = process.env.GFW_TOKEN;
  if (!jeton) return NextResponse.json({ escales: null });
  const enCache = cache.get(mmsi);
  if (enCache && Date.now() - enCache.date < CACHE_MS) return NextResponse.json({ escales: enCache.escales });
  const lire = async (chemin: string) => {
    const r = await fetch(`${API}${chemin}`, { signal: AbortSignal.timeout(10_000), cache: "no-store", headers: { Authorization: `Bearer ${jeton}` } });
    if (!r.ok) throw new Error(`Global Fishing Watch a répondu ${r.status}`);
    return r.json();
  };
  try {
    const id = idDepuisRecherche(await lire(`/vessels/search?query=${mmsi}&datasets[0]=public-global-vessel-identity:latest`), mmsi);
    let escales: Escale[] = [];
    if (id) {
      const jour = (ms: number) => new Date(ms).toISOString().slice(0, 10);
      const fin = Date.now(), debut = fin - 183 * 86_400_000;
      escales = convertirEscales(await lire(
        `/events?datasets[0]=public-global-port-visits-events:latest&vessels[0]=${encodeURIComponent(id)}` +
        `&start-date=${jour(debut)}&end-date=${jour(fin)}&limit=30&offset=0`,
      )).slice(0, 15);
    }
    cache.set(mmsi, { date: Date.now(), escales });
    if (cache.size > 300) cache.clear();
    return NextResponse.json({ escales });
  } catch (e) {
    console.error("Global Fishing Watch :", e);
    return NextResponse.json({ erreur: "Escales indisponibles." }, { status: 502 });
  }
}
