// Route serveur : /api/historique-bateau?mmsi=227000001
// Les positions du bateau sur les 30 derniers jours (une toutes les 45 min),
// avec l'heure et la vitesse, pour trouver ses escales.
// Source : Open Waters (gratuit, sans jeton ; 1 000 positions au plus par demande).
import { NextResponse } from "next/server";
import type { PointDate } from "@/lib/carnet.ts";

export const dynamic = "force-dynamic";

const API_BATEAUX = process.env.AIS_API_URL ?? "https://ais.openwaters.io";
const MODE_DEMO = process.env.AIS_DEMO === "1";
/** L'historique change lentement : on garde les réponses 30 minutes. */
const CACHE_MS = 30 * 60_000;
type Historique = { points: PointDate[]; vitesses: (number | null)[] };
const cache = new Map<number, { date: number; historique: Historique }>();

/** Lit la réponse GeoJSON d'Open Waters (coordonnées + tableaux « times » et « sog » alignés). */
function convertir(reponse: unknown): Historique {
  const r = reponse as { geometry?: { type?: string; coordinates?: unknown }; properties?: { times?: unknown[]; sog?: unknown[] } } | null;
  const coords = r?.geometry?.type === "LineString" && Array.isArray(r.geometry.coordinates) ? (r.geometry.coordinates as unknown[]) : [];
  const temps = r?.properties?.times ?? [];
  const sog = r?.properties?.sog ?? [];
  const historique: Historique = { points: [], vitesses: [] };
  coords.forEach((c, i) => {
    const t = Date.parse(String(temps[i] ?? ""));
    if (!Array.isArray(c) || typeof c[0] !== "number" || typeof c[1] !== "number" || Number.isNaN(t)) return;
    historique.points.push([c[0], c[1], t]);
    historique.vitesses.push(typeof sog[i] === "number" ? (sog[i] as number) : null);
  });
  return historique;
}

/** Un faux historique pour le mode démo : en route, escale au Havre, en route. */
function historiqueDemo(): Historique {
  const h = 3600_000, t0 = Date.now() - 20 * h;
  const points: PointDate[] = [], vitesses: number[] = [];
  for (let i = 0; i <= 8; i++) { points.push([-1.6 + i * 0.15, 49.7 - i * 0.03, t0 + i * 0.75 * h]); vitesses.push(13); }
  for (let i = 1; i <= 8; i++) { points.push([0.1, 49.48, t0 + 6 * h + i * 0.75 * h]); vitesses.push(0); }
  for (let i = 1; i <= 8; i++) { points.push([0.1 - i * 0.1, 49.48 + i * 0.04, t0 + 12 * h + i * 0.75 * h]); vitesses.push(12); }
  return { points, vitesses };
}

export async function GET(requete: Request) {
  const mmsi = Number(new URL(requete.url).searchParams.get("mmsi"));
  if (!Number.isInteger(mmsi) || mmsi < 100_000_000 || mmsi > 999_999_999) {
    return NextResponse.json({ erreur: "Paramètres invalides." }, { status: 400 });
  }
  if (MODE_DEMO) return NextResponse.json(historiqueDemo());
  const enCache = cache.get(mmsi);
  if (enCache && Date.now() - enCache.date < CACHE_MS) return NextResponse.json(enCache.historique);
  try {
    const depuis = new Date(Date.now() - 30 * 24 * 3600_000).toISOString();
    const reponse = await fetch(`${API_BATEAUX}/v1/vessels/${mmsi}/track?from=${depuis}&interval=45m&limit=1000`, {
      signal: AbortSignal.timeout(10_000), cache: "no-store",
    });
    if (reponse.status === 404) return NextResponse.json({ points: [], vitesses: [] });
    if (!reponse.ok) throw new Error(`Open Waters a répondu ${reponse.status}`);
    const historique = convertir(await reponse.json());
    cache.set(mmsi, { date: Date.now(), historique });
    if (cache.size > 100) cache.delete(cache.keys().next().value as number);
    return NextResponse.json(historique);
  } catch (e) {
    console.error("Historique bateau :", e);
    return NextResponse.json({ erreur: "Historique du bateau indisponible." }, { status: 502 });
  }
}
