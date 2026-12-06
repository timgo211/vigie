// Route serveur : /api/satellites?groupe=stations (ou visual, gnss, weather…)
// Les éléments orbitaux des satellites, au format JSON (voir lib/sources-satellites.ts).
// Le calcul des positions se fait dans le téléphone.
import { NextResponse } from "next/server";
import { elementsGroupe, GROUPES } from "@/lib/sources-satellites.ts";

export const dynamic = "force-dynamic";

export async function GET(requete: Request) {
  const groupe = new URL(requete.url).searchParams.get("groupe") ?? "stations";
  if (!GROUPES[groupe]) return NextResponse.json({ erreur: "Groupe inconnu." }, { status: 400 });
  const r = await elementsGroupe(groupe);
  return NextResponse.json(r, { status: "erreur" in r ? 503 : 200 });
}
