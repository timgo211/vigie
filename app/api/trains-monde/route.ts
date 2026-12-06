// Route serveur : /api/trains-monde?latMin=..&latMax=..&lonMin=..&lonMax=..&zoom=8
// Renvoie les tronçons parcourus par les trains de la zone dans les
// prochaines minutes (source : Transitous, gratuit, projets open source et
// non commerciaux). L'appli en déduit la position de chaque train.
import { NextResponse } from "next/server";
import { lireZone } from "@/lib/bateaux.ts";
import { convertirSegments, type SegmentTrain } from "@/lib/trains-monde.ts";

export const dynamic = "force-dynamic";

const API = process.env.TRANSITOUS_API_URL ?? "https://api.transitous.org";
const MODE_DEMO = process.env.TRAINS_DEMO === "1";
const DELAI_MAX_MS = 10_000;
/** Les tronçons couvrent les 3 prochaines minutes ; on les garde 1 minute. */
const FENETRE_MS = 3 * 60_000;
const CACHE_MS = 60_000;
/** En dessous de ce zoom, la zone est trop grande (des milliers de trains). */
const ZOOM_MIN = 5;

const cache = new Map<string, { date: number; segments: SegmentTrain[] }>();

export async function GET(requete: Request) {
  const params = new URL(requete.url).searchParams;
  const zone = lireZone(params);
  const zoom = Math.floor(Number(params.get("zoom")));
  if (!zone || !Number.isFinite(zoom)) return NextResponse.json({ erreur: "Paramètres invalides." }, { status: 400 });
  if (zoom < ZOOM_MIN) return NextResponse.json({ segments: [] });
  if (MODE_DEMO) {
    const { segmentsExemple } = await import("@/lib/exemple-trains.ts");
    return NextResponse.json({ segments: segmentsExemple() });
  }

  // Zone arrondie : deux téléphones qui regardent à peu près la même chose
  // partagent la même réponse (moins d'appels à Transitous).
  const r = (n: number) => n.toFixed(1);
  const cle = `${zoom}/${r(zone.latMin)},${r(zone.lonMin)},${r(zone.latMax)},${r(zone.lonMax)}`;
  const enCache = cache.get(cle);
  if (enCache && Date.now() - enCache.date < CACHE_MS) return NextResponse.json({ segments: enCache.segments });

  // Précision des tracés conseillée par Transitous selon le zoom.
  const precision = zoom >= 11 ? 5 : zoom >= 8 ? 4 : 3;
  const maintenant = Date.now();
  const adresse =
    `${API}/api/v6/map/trips?zoom=${zoom}&precision=${precision}` +
    `&min=${r(zone.latMin)},${r(zone.lonMin)}&max=${r(zone.latMax)},${r(zone.lonMax)}` +
    `&startTime=${new Date(maintenant).toISOString()}&endTime=${new Date(maintenant + FENETRE_MS).toISOString()}`;
  try {
    const reponse = await fetch(adresse, {
      signal: AbortSignal.timeout(DELAI_MAX_MS),
      cache: "no-store",
      // Transitous demande de se présenter, avec un moyen de contact.
      headers: { "User-Agent": "Vigie/1.0 (+https://github.com/timgo211/vigie)" },
    });
    if (!reponse.ok) throw new Error(`Transitous a répondu ${reponse.status}`);
    const segments = convertirSegments(await reponse.json(), precision);
    cache.set(cle, { date: Date.now(), segments });
    if (cache.size > 200) cache.clear();
    return NextResponse.json({ segments });
  } catch (e) {
    console.error("Transitous :", e);
    return NextResponse.json({ erreur: "Trains en mouvement indisponibles." }, { status: 502 });
  }
}
