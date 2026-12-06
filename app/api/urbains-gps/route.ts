// Route serveur : /api/urbains-gps?latMin=..&latMax=..&lonMin=..&lonMax=..
// Bus et trams avec leur vraie position GPS (réseaux qui la publient en
// données ouvertes, par exemple la TaM à Montpellier, licence ODbL).
import { NextResponse } from "next/server";
import { lireZone } from "@/lib/bateaux.ts";
import { vehiculesGpsDansZone } from "@/lib/sources-urbains-gps.ts";

export const dynamic = "force-dynamic";

export async function GET(requete: Request) {
  const zone = lireZone(new URL(requete.url).searchParams);
  if (!zone) return NextResponse.json({ erreur: "Paramètres invalides." }, { status: 400 });
  // Zone trop grande (plus d'un degré de côté) : rien, il y aurait trop de véhicules.
  if (zone.latMax - zone.latMin > 1.5 || zone.lonMax - zone.lonMin > 2) return NextResponse.json({ vehicules: [] });
  return NextResponse.json({ vehicules: await vehiculesGpsDansZone(zone) });
}
