// Route serveur, deux usages :
//   /api/vessels?latMin=..&latMax=..&lonMin=..&lonMax=..  → les bateaux de la zone visible
//   /api/vessels?q=BELLE                                  → chercher par nom ou MMSI
//
// Les données viennent d'Open Waters, lu sans jeton (voir lib/openwaters.ts).
// Le navigateur passe par ici : on garde les réponses 5 secondes en cache
// pour rester sous la limite de 120 demandes par minute.

import { NextResponse } from "next/server";
import { noterSource } from "@/lib/etat-sources.ts";
import { bateauxDansZone, chercherBateaux, lireZone } from "@/lib/bateaux.ts";
import { bateauxExemple } from "@/lib/exemple-bateaux.ts";
import { convertirOpenWaters, limiterZone } from "@/lib/openwaters.ts";
import { fusionnerBateaux } from "@/lib/digitraffic.ts";
import { bateauxDigitraffic } from "@/lib/sources-digitraffic.ts";

export const dynamic = "force-dynamic";

const API = process.env.AIS_API_URL ?? "https://ais.openwaters.io";
const MODE_DEMO = process.env.AIS_DEMO === "1";
const DUREE_CACHE_MS = 5_000;
const DELAI_MAX_MS = 8_000;
/** En cas de panne, une réponse de moins d'une minute est resservie. */
const SECOURS_MAX_MS = 60_000;

// Petit cache en mémoire : adresse Open Waters → réponse et date.
const cache = new Map<string, { date: number; donnees: unknown }>();

async function appelerOpenWaters(chemin: string) {
  const enCache = cache.get(chemin);
  if (enCache && Date.now() - enCache.date < DUREE_CACHE_MS) return enCache.donnees as { features?: [] };

  try {
    const reponse = await fetch(`${API}${chemin}`, { signal: AbortSignal.timeout(DELAI_MAX_MS), cache: "no-store" });
    if (!reponse.ok) throw new Error(`Open Waters a répondu ${reponse.status}`);
    const donnees = await reponse.json();
    if (cache.size > 500) cache.clear();
    cache.set(chemin, { date: Date.now(), donnees });
    return donnees;
  } catch (e) {
    // Panne passagère : les bateaux vus il y a moins d'une minute valent mieux qu'une carte vide.
    if (enCache && Date.now() - enCache.date < SECOURS_MAX_MS) return enCache.donnees as { features?: [] };
    throw e;
  }
}

function erreur(message: string, statut: number) {
  return NextResponse.json({ erreur: message }, { status: statut });
}

export async function GET(requete: Request) {
  const params = new URL(requete.url).searchParams;
  const recherche = params.get("q")?.trim() ?? null;
  const zone = lireZone(params);

  if (recherche !== null) {
    if (recherche.length < 2 || recherche.length > 40) {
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

  let chemin: string;
  if (recherche !== null) {
    // 9 chiffres = un MMSI ; sinon une recherche par nom.
    chemin = /^\d{9}$/.test(recherche)
      ? `/v1/vessels?mmsi=${recherche}`
      : `/v1/vessels?q=${encodeURIComponent(recherche)}`;
  } else {
    // Sans jeton, une demande couvre au plus 100 degrés carrés : si la carte
    // montre une zone plus grande, on demande le centre de la carte.
    const z = limiterZone(zone!);
    // On arrondit (environ 1 km) pour que des zones presque identiques
    // partagent la même réponse en cache.
    const a = (n: number) => n.toFixed(2);
    chemin = `/v1/vessels?bbox=${a(z.latMin)},${a(z.lonMin)},${a(z.latMax)},${a(z.lonMax)}`;
  }

  // En Finlande, Digitraffic complète Open Waters (en parallèle ; [] ailleurs).
  const enPlus = recherche === null ? bateauxDigitraffic(zone!) : Promise.resolve([]);
  try {
    const donnees = await appelerOpenWaters(chemin);
    noterSource("bateaux", true);
    return NextResponse.json({ bateaux: fusionnerBateaux(convertirOpenWaters(donnees), await enPlus) });
  } catch (e) {
    noterSource("bateaux", false, e instanceof Error ? e.message : String(e));
    // Open Waters en panne : on montre au moins ceux de Digitraffic s'il y en a.
    const secours = await enPlus;
    if (secours.length) return NextResponse.json({ bateaux: secours });
    console.error("Erreur Open Waters :", e);
    return erreur("Les données des bateaux sont momentanément indisponibles.", 502);
  }
}
