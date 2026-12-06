// Route serveur : /api/escales?mmsi=227000001 → les escales des 6 derniers mois
// (source : Global Fishing Watch, jeton gratuit GFW_TOKEN sur Netlify).
// Sans jeton : { escales: null } et la fiche n'affiche rien.
import { NextResponse } from "next/server";
import { noterSource } from "@/lib/etat-sources.ts";
import { convertirEscales, idDepuisRecherche, idsDepuisRecherche, type Escale } from "@/lib/gfw.ts";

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
    const recherche = await lire(`/vessels/search?query=${mmsi}&datasets[0]=public-global-vessel-identity:latest`);
    const id = idDepuisRecherche(recherche, mmsi);
    const ids = idsDepuisRecherche(recherche, mmsi);
    if (id && !ids.includes(id)) ids.push(id);
    let escales: Escale[] = [];
    let brutes = 0;
    let format: { cles: string[]; visite: string[] } | null = null;
    if (id) {
      const jour = (ms: number) => new Date(ms).toISOString().slice(0, 10);
      const fin = Date.now(), debut = fin - 183 * 86_400_000;
      const evenements = await lire(
        `/events?datasets[0]=public-global-port-visits-events:latest&${ids.map((x, i) => `vessels[${i}]=${encodeURIComponent(x)}`).join("&")}` +
        `&start-date=${jour(debut)}&end-date=${jour(fin)}&limit=50&offset=0`,
      );
      brutes = Array.isArray(evenements?.entries) ? evenements.entries.length : -1;
      // Les noms des champs du premier événement, pour vérifier le format lu.
      if (brutes > 0) {
        const e0 = evenements.entries[0] as Record<string, unknown>;
        format = { cles: Object.keys(e0), visite: Object.keys((e0.port_visit ?? e0.portVisit ?? {}) as object) };
      }
      escales = convertirEscales(evenements).slice(0, 15);
    }
    cache.set(mmsi, { date: Date.now(), escales });
    if (cache.size > 300) cache.clear();
    // « diagnostic » : de quoi comprendre une liste vide (navire trouvé ? combien d'événements ?).
    const entrees = (recherche as { entries?: unknown[] } | null)?.entries;
    noterSource("escales", true);
    return NextResponse.json({ escales, diagnostic: { navires: Array.isArray(entrees) ? entrees.length : -1, id: Boolean(id), evenements: brutes, format } });
  } catch (e) {
    noterSource("escales", false, e instanceof Error ? e.message : String(e));
    console.error("Global Fishing Watch :", e);
    return NextResponse.json({ erreur: "Escales indisponibles." }, { status: 502 });
  }
}
