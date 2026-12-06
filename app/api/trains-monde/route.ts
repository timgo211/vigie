// Route serveur : /api/trains-monde?latMin=..&latMax=..&lonMin=..&lonMax=..&zoom=8
// Renvoie les tronçons parcourus par les trains de la zone dans les
// prochaines minutes (source : Transitous, gratuit, projets open source et
// non commerciaux). L'appli en déduit la position de chaque train.
import { NextResponse } from "next/server";
import { noterSource } from "@/lib/etat-sources.ts";
import { lireZone } from "@/lib/bateaux.ts";
import { segmentsDansZone } from "@/lib/sources-trains-monde.ts";

export const dynamic = "force-dynamic";

/** En dessous de ce zoom, la zone est trop grande (des milliers de trains). */
const ZOOM_MIN = 5;

export async function GET(requete: Request) {
  const params = new URL(requete.url).searchParams;
  const zone = lireZone(params);
  const zoom = Math.floor(Number(params.get("zoom")));
  if (!zone || !Number.isFinite(zoom)) return NextResponse.json({ erreur: "Paramètres invalides." }, { status: 400 });
  if (zoom < ZOOM_MIN) return NextResponse.json({ segments: [] });
  try {
    const segments = await segmentsDansZone(zone, zoom);
    noterSource("trains-monde", true);
    return NextResponse.json({ segments });
  } catch (e) {
    noterSource("trains-monde", false, e instanceof Error ? e.message : String(e));
    console.error("Transitous :", e);
    return NextResponse.json({ erreur: "Trains en mouvement indisponibles." }, { status: 502 });
  }
}
