// /api/webcams?lat=..&lon=..&rayon=.. : webcams publiques en direct autour d'un lieu.
// Source : Windy Webcams. La clé gratuite est lue dans la variable
// d'environnement WINDY_WEBCAMS_KEY (à ajouter sur Netlify).
// Sans clé, on répond une liste vide : l'appli cache simplement la partie webcams.
import { NextResponse } from "next/server";
import { noterSource } from "@/lib/etat-sources.ts";
import { adresseWebcams, convertirWebcams, type Webcam } from "@/lib/webcams.ts";

export const dynamic = "force-dynamic";

// Petit cache en mémoire : les images de l'offre gratuite expirent après 10 min,
// donc on garde les réponses 5 minutes au plus.
const DUREE_CACHE_MS = 5 * 60_000;
const cache = new Map<string, { quand: number; webcams: Webcam[] }>();

export async function GET(requete: Request) {
  const cle = process.env.WINDY_WEBCAMS_KEY;
  if (!cle) return NextResponse.json({ webcams: [], cle: false });

  const p = new URL(requete.url).searchParams;
  const lat = Number(p.get("lat")), lon = Number(p.get("lon"));
  const rayon = Math.min(50, Math.max(1, Number(p.get("rayon")) || 10));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return NextResponse.json({ erreur: "Position invalide." }, { status: 400 });
  }

  const adresse = adresseWebcams(lat, lon, rayon);
  const enCache = cache.get(adresse);
  if (enCache && Date.now() - enCache.quand < DUREE_CACHE_MS) {
    return NextResponse.json({ webcams: enCache.webcams, cle: true });
  }
  try {
    const reponse = await fetch(adresse, {
      headers: { "x-windy-api-key": cle },
      signal: AbortSignal.timeout(8000),
    });
    if (!reponse.ok) throw new Error(`Windy a répondu ${reponse.status}`);
    const webcams = convertirWebcams(await reponse.json());
    cache.set(adresse, { quand: Date.now(), webcams });
    if (cache.size > 200) cache.delete(cache.keys().next().value as string);
    noterSource("webcams", true);
    return NextResponse.json({ webcams, cle: true });
  } catch (e) {
    noterSource("webcams", false, e instanceof Error ? e.message : String(e));
    // En cas de souci, pas de webcams (sans bloquer la fiche).
    return NextResponse.json({ webcams: [], cle: true });
  }
}
