// Route serveur : /api/aircraft
//
// Deux usages :
//   /api/aircraft?lat=48.85&lon=2.35&dist=100  → les avions autour d'un point
//   /api/aircraft?callsign=AFR1234             → chercher un vol par indicatif
//
// Le navigateur n'appelle jamais adsb.lol directement : il passe par ici.
// Cela permet de garder les réponses en cache quelques secondes, pour ne pas
// envoyer trop de requêtes à adsb.lol quand plusieurs personnes regardent
// la même zone.

import { NextResponse } from "next/server";
import { noterSource } from "@/lib/etat-sources.ts";
import { convertirAvions, nettoyerIndicatif, type AvionBrut } from "@/lib/avions.ts";
import { avionsExemple } from "@/lib/exemple.ts";
import { avionsAutourDe, avionsParIndicatif, TropDeDemandes } from "@/lib/sources-avions.ts";

// Cette route doit s'exécuter à chaque appel (pas de page figée au build).
export const dynamic = "force-dynamic";

const MODE_DEMO = process.env.ADSB_DEMO === "1";

/** En mode démo : les avions d'exemple, filtrés si on cherche un indicatif. */
function donneesDemo(chemin: string): { ac: AvionBrut[] } {
  const { ac } = avionsExemple();
  const indicatif = chemin.match(/^\/v2\/callsign\/(.+)$/)?.[1];
  if (!indicatif) return { ac };
  return { ac: ac.filter((a) => (a.flight ?? "").trim() === indicatif) };
}

function erreur(message: string, statut: number) {
  return NextResponse.json({ erreur: message }, { status: statut });
}

export async function GET(requete: Request) {
  const params = new URL(requete.url).searchParams;

  let demande: () => Promise<{ ac?: AvionBrut[] }>;
  const callsign = params.get("callsign");

  if (callsign !== null) {
    const indicatif = nettoyerIndicatif(callsign);
    if (!indicatif || indicatif.length > 8) {
      return erreur("Indicatif de vol invalide.", 400);
    }
    demande = () => (MODE_DEMO ? Promise.resolve(donneesDemo(`/v2/callsign/${indicatif}`)) : avionsParIndicatif(indicatif));
  } else {
    const lat = Number(params.get("lat"));
    const lon = Number(params.get("lon"));
    const dist = Number(params.get("dist") ?? 100);
    const valide =
      params.has("lat") && params.has("lon") &&
      Number.isFinite(lat) && Number.isFinite(lon) && Number.isFinite(dist) &&
      Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && dist > 0;
    if (!valide) return erreur("Paramètres lat, lon ou dist invalides.", 400);

    // Les positions sont arrondies (environ 10 km) dans lib/sources-avions.ts,
    // pour que deux personnes qui regardent presque la même zone partagent la réponse.
    demande = () => (MODE_DEMO ? Promise.resolve(donneesDemo("")) : avionsAutourDe(lat, lon, dist));
  }

  try {
    const reponse = await demande();
    const avions = convertirAvions(reponse);
    // `vieille` : tous les services ont échoué, on ressert la dernière bonne réponse.
    if ("vieille" in reponse && reponse.vieille) {
      noterSource("avions", false, "services injoignables, dernière réponse resservie");
      return NextResponse.json({ avions, vieille: true });
    }
    noterSource("avions", true);
    return NextResponse.json({ avions });
  } catch (e) {
    noterSource("avions", false, e instanceof Error ? e.message : String(e));
    if (e instanceof TropDeDemandes) {
      const minutes = Math.max(1, Math.ceil(e.reessayerDans / 60_000));
      return erreur(`Trop de demandes aux services d'avions : réessai automatique dans ${minutes} min environ.`, 503);
    }
    console.error("Avions :", e);
    return erreur("Les données des avions sont momentanément indisponibles.", 502);
  }
}
