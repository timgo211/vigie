// Route serveur, deux usages :
//   /api/trains?latMin=..&latMax=..&lonMin=..&lonMax=..  → les gares de la zone visible
//   /api/trains?uic=87391003                              → une gare : prochains départs et alertes
//
// Données SNCF ouvertes (licence ODbL), voir lib/trains.ts.

import { NextResponse } from "next/server";
import { noterSource } from "@/lib/etat-sources.ts";
import { lireZone } from "@/lib/bateaux.ts";
import { alertesDeLaGare, departsDeLaGare, garesDansZone, type Depart } from "@/lib/trains.ts";
import { convertirDepartsSncf } from "@/lib/sncf-api.ts";
import { chargerAlertes, chargerGares, chargerTrajets } from "@/lib/sources-trains.ts";

export const dynamic = "force-dynamic";
// Le premier chargement de la liste des gares peut prendre quelques secondes.
export const maxDuration = 60;

const CACHE_SNCF_MS = 60_000;
const cacheSncf = new Map<string, { date: number; departs: Depart[] }>();

/** Départs via l'API SNCF (null sans clé ou en cas de panne). */
async function departsSncf(uic: string): Promise<Depart[] | null> {
  // Clé de l'API SNCF, ou à défaut clé Navitia (même moteur, couverture « sncf »).
  const cle = process.env.SNCF_API_KEY ?? process.env.NAVITIA_API_KEY;
  if (!cle) return null;
  const base = process.env.SNCF_API_KEY ? "https://api.sncf.com/v1" : "https://api.navitia.io/v1";
  const enCache = cacheSncf.get(uic);
  if (enCache && Date.now() - enCache.date < CACHE_SNCF_MS) return enCache.departs;
  try {
    const r = await fetch(
      `${base}/coverage/sncf/stop_areas/stop_area:SNCF:${uic}/departures?count=15&data_freshness=realtime`,
      { signal: AbortSignal.timeout(8_000), cache: "no-store", headers: { Authorization: `Basic ${Buffer.from(`${cle}:`).toString("base64")}` } },
    );
    if (!r.ok) throw new Error(`API SNCF : ${r.status}`);
    const departs = convertirDepartsSncf(await r.json());
    cacheSncf.set(uic, { date: Date.now(), departs });
    if (cacheSncf.size > 300) cacheSncf.clear();
    return departs;
  } catch (e) {
    console.error("API SNCF :", e);
    return null;
  }
}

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
      // Avec une clé API SNCF : les départs officiels (plus complets) ; sinon le GTFS-RT.
      const officiels = await departsSncf(uic);
      return NextResponse.json({
        gare,
        source: officiels ? "api-sncf" : "gtfs-rt",
        departs: officiels ?? (trajets ? departsDeLaGare(trajets, uic, gares) : null),
        alertes: alertes && trajets ? alertesDeLaGare(alertes, trajets, uic) : null,
      });
    }

    const zone = lireZone(params);
    if (!zone) return erreur("Paramètres latMin, latMax, lonMin ou lonMax invalides.", 400);
    const gares = await chargerGares();
    noterSource("trains", true);
    return NextResponse.json({ gares: garesDansZone(gares.values(), zone) });
  } catch (e) {
    noterSource("trains", false, e instanceof Error ? e.message : String(e));
    console.error("Erreur données SNCF :", e);
    return erreur("Les données des trains sont momentanément indisponibles.", 502);
  }
}
