// /api/resume?lat=..&lon=.. : un résumé très court de ce qui passe autour
// d'un point (pour le widget Android de l'écran d'accueil).
import { NextResponse } from "next/server";
import { avionsAutour, bateauxAutour, trainsAutour } from "@/lib/sources-veille.ts";
import { lireReglages } from "@/lib/veille.ts";
import { resumeAutour } from "@/lib/resume.ts";

export const dynamic = "force-dynamic";

export async function GET(requete: Request) {
  const p = new URL(requete.url).searchParams;
  const reglages = lireReglages({ latitude: p.get("lat"), longitude: p.get("lon"), rayonKm: 25 });
  if (!reglages) return NextResponse.json({ erreur: "Position invalide." }, { status: 400 });
  // Si une source ne répond pas, on fait avec les autres.
  const [avions, bateaux, trains] = await Promise.all([
    avionsAutour(reglages).catch(() => []),
    bateauxAutour(reglages).catch(() => []),
    trainsAutour(reglages).catch(() => []),
  ]);
  return NextResponse.json(resumeAutour(reglages, avions, bateaux, trains));
}
