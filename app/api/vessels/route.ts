// Route serveur, deux usages :
//   /api/vessels?latMin=..&latMax=..&lonMin=..&lonMax=..  → les bateaux de la zone visible
//   /api/vessels?q=BELLE                                  → chercher par nom ou MMSI
// Les données
// viennent du serveur relais AISStream (dossier "relais"), dont l'adresse
// est dans la variable RELAIS_URL.

import { NextResponse } from "next/server";
import { bateauxDansZone, chercherBateaux, lireZone } from "@/lib/bateaux.ts";
import { bateauxExemple } from "@/lib/exemple-bateaux.ts";

export const dynamic = "force-dynamic";

const RELAIS = process.env.RELAIS_URL;
const MODE_DEMO = process.env.AIS_DEMO === "1";
const DELAI_MAX_MS = 8_000;

function erreur(message: string, statut: number) {
  return NextResponse.json({ erreur: message }, { status: statut });
}

export async function GET(requete: Request) {
  const params = new URL(requete.url).searchParams;
  const recherche = params.get("q");
  const zone = lireZone(params);

  if (recherche !== null) {
    if (recherche.trim().length < 2 || recherche.length > 40) {
      return erreur("Tape au moins 2 caractères du nom, ou le numéro MMSI.", 400);
    }
  } else if (!zone) {
    return erreur("Paramètres latMin, latMax, lonMin ou lonMax invalides.", 400);
  }

  if (MODE_DEMO) {
    const liste = recherche !== null
      ? chercherBateaux(bateauxExemple(), recherche)
      : bateauxDansZone(bateauxExemple(), zone!, Infinity);
    return NextResponse.json({ bateaux: liste });
  }
  if (!RELAIS) {
    return erreur("Les bateaux ne sont pas encore configurés (RELAIS_URL manquant).", 503);
  }

  let adresse: string;
  if (recherche !== null) {
    adresse = `${RELAIS}/recherche?q=${encodeURIComponent(recherche.trim())}`;
  } else {
    // On arrondit la zone (environ 1 km) : des zones presque identiques
    // donnent la même adresse, ce qui aide les caches.
    const arrondi = (n: number) => n.toFixed(2);
    adresse =
      `${RELAIS}/bateaux?latMin=${arrondi(zone!.latMin)}&latMax=${arrondi(zone!.latMax)}` +
      `&lonMin=${arrondi(zone!.lonMin)}&lonMax=${arrondi(zone!.lonMax)}`;
  }

  try {
    const reponse = await fetch(adresse, { signal: AbortSignal.timeout(DELAI_MAX_MS), cache: "no-store" });
    if (!reponse.ok) throw new Error(`Le relais a répondu ${reponse.status}`);
    const donnees = await reponse.json();
    return NextResponse.json({ bateaux: donnees.bateaux ?? [] });
  } catch (e) {
    console.error("Erreur du relais AIS :", e);
    return erreur("Les données des bateaux sont momentanément indisponibles.", 502);
  }
}
