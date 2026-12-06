// Route serveur, deux usages :
//   /api/trains?latMin=..&latMax=..&lonMin=..&lonMax=..  → les gares de la zone visible
//   /api/trains?uic=87391003                              → une gare : prochains départs et alertes
//
// Données SNCF ouvertes (licence ODbL), voir lib/trains.ts.

import { NextResponse } from "next/server";
import { lireZone } from "@/lib/bateaux.ts";
import { alertesDeLaGare, departsDeLaGare, garesDansZone } from "@/lib/trains.ts";
import { chargerAlertes, chargerGares, chargerTrajets } from "@/lib/sources-trains.ts";

export const dynamic = "force-dynamic";
// Le premier chargement de la liste des gares peut prendre quelques secondes.
export const maxDuration = 60;

function erreur(message: string, statut: number) {
  return NextResponse.json({ erreur: message }, { status: statut });
}

export async function GET(requete: Request) {
  const params = new URL(requete.url).searchParams;
  const uic = params.get("uic");

  try {
    if (uic !== null) {
      if (!/^\d{8}$/.test(uic)) return erreur("Code de gare invalide.", 400);
      const gares = await chargerGares();
      const gare = gares.get(uic);
      if (!gare) return erreur("Gare inconnue.", 404);

      // Si le temps réel est en panne, on affiche quand même la gare.
      const [trajets, alertes] = await Promise.all([
        chargerTrajets().catch((e) => { console.error("Trip Updates SNCF :", e); return null; }),
        chargerAlertes().catch((e) => { console.error("Alertes SNCF :", e); return null; }),
      ]);
      return NextResponse.json({
        gare,
        departs: trajets ? departsDeLaGare(trajets, uic, gares) : null,
        alertes: alertes && trajets ? alertesDeLaGare(alertes, trajets, uic) : null,
      });
    }

    const zone = lireZone(params);
    if (!zone) return erreur("Paramètres latMin, latMax, lonMin ou lonMax invalides.", 400);
    const gares = await chargerGares();
    return NextResponse.json({ gares: garesDansZone(gares.values(), zone) });
  } catch (e) {
    console.error("Erreur données SNCF :", e);
    return erreur("Les données des trains sont momentanément indisponibles.", 502);
  }
}
