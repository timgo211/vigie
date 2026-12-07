// Route serveur : /api/metar?icao=LFML → la météo officielle de l'aéroport.
// Source : aviationweather.gov (gratuit, sans clé), secours : fichier texte NOAA. Cache 5 minutes.
import { NextResponse } from "next/server";
import { noterSource } from "@/lib/etat-sources.ts";
import { convertirMetar, metarDepuisTexte, type Metar } from "@/lib/metar.ts";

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
    const metar = await chercherMetar(icao);
    cache.set(icao, { date: Date.now(), metar });
    if (cache.size > 500) cache.clear();
    noterSource("metar", true);
    return NextResponse.json({ metar });
  } catch (e) {
    noterSource("metar", false, e instanceof Error ? e.message : String(e));
    console.error("METAR :", e);
    // Mieux vaut une météo un peu ancienne que rien.
    if (enCache) return NextResponse.json({ metar: enCache.metar });
    return NextResponse.json({ erreur: "Météo de l'aéroport indisponible." }, { status: 502 });
  }
}

const ENTETES = { "User-Agent": "Vigie/1.0 (+https://github.com/timgo211/vigie)" };

/** aviationweather.gov (2 essais), puis le fichier texte de la NOAA en secours. */
async function chercherMetar(icao: string): Promise<Metar | null> {
  let derniere: unknown = null;
  for (const delai of [12_000, 12_000]) {
    try {
      const r = await fetch(`https://aviationweather.gov/api/data/metar?ids=${icao}&format=json`, {
        signal: AbortSignal.timeout(delai), cache: "no-store", headers: ENTETES,
      });
      // 204 = pas de METAR pour cet aéroport (petits terrains).
      if (r.status === 204) return null;
      if (!r.ok) throw new Error(`aviationweather a répondu ${r.status}`);
      return convertirMetar(await r.json());
    } catch (e) {
      derniere = e;
    }
  }
  // Secours : le même service NOAA, en simple fichier texte.
  try {
    const r = await fetch(`https://tgftp.nws.noaa.gov/data/observations/metar/stations/${icao}.TXT`, {
      signal: AbortSignal.timeout(10_000), cache: "no-store", headers: ENTETES,
    });
    if (r.status === 404) return null; // pas de METAR pour ce terrain
    if (!r.ok) throw new Error(`NOAA (secours) a répondu ${r.status}`);
    return metarDepuisTexte(await r.text());
  } catch (e) {
    const premier = derniere instanceof Error ? derniere.message : String(derniere);
    throw new Error(`${premier} ; secours : ${e instanceof Error ? e.message : String(e)}`);
  }
}
