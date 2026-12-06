// Téléchargement des données SNCF, avec un cache en mémoire.
// Utilisé seulement côté serveur (routes /api/trains).
import { lireFluxTempsReel, lireGares, type Gare } from "./trains.ts";
import { alertesExemple, gtfsExemple, tripUpdatesExemple } from "./exemple-trains.ts";

const URL_GTFS = process.env.SNCF_GTFS_URL ??
  "https://eu.ftp.opendatasoft.com/sncf/plandata/Export_OpenData_SNCF_GTFS_NewTripId.zip";
const URL_TRIP_UPDATES = process.env.SNCF_TRIP_UPDATES_URL ??
  "https://proxy.transport.data.gouv.fr/resource/sncf-gtfs-rt-trip-updates";
const URL_ALERTES = process.env.SNCF_ALERTS_URL ??
  "https://proxy.transport.data.gouv.fr/resource/sncf-gtfs-rt-service-alerts";
const MODE_DEMO = process.env.TRAINS_DEMO === "1";

/** La liste des gares change rarement : on la garde 12 heures. */
const DUREE_GARES_MS = 12 * 60 * 60 * 1000;
/** Le temps réel SNCF est mis à jour toutes les 2 minutes : on le garde 1 minute. */
const DUREE_TEMPS_REEL_MS = 60 * 1000;

async function telecharger(adresse: string, delaiMs: number): Promise<Uint8Array> {
  const reponse = await fetch(adresse, { signal: AbortSignal.timeout(delaiMs), cache: "no-store" });
  if (!reponse.ok) throw new Error(`${adresse} a répondu ${reponse.status}`);
  return new Uint8Array(await reponse.arrayBuffer());
}

/**
 * Petit cache : garde le résultat de `charger` pendant `dureeMs`, et ne lance
 * qu'un seul téléchargement à la fois même si plusieurs demandes arrivent.
 */
function enCache<T>(dureeMs: number, charger: () => Promise<T>) {
  let valeur: { date: number; donnees: T } | null = null;
  let enCours: Promise<T> | null = null;
  return async (): Promise<T> => {
    if (valeur && Date.now() - valeur.date < dureeMs) return valeur.donnees;
    enCours ??= charger()
      .then((donnees) => { valeur = { date: Date.now(), donnees }; return donnees; })
      .finally(() => { enCours = null; });
    return enCours;
  };
}

export const chargerGares = enCache<Map<string, Gare>>(DUREE_GARES_MS, async () =>
  lireGares(MODE_DEMO ? gtfsExemple() : await telecharger(URL_GTFS, 60_000)));

export const chargerTrajets = enCache(DUREE_TEMPS_REEL_MS, async () =>
  lireFluxTempsReel(MODE_DEMO ? tripUpdatesExemple() : await telecharger(URL_TRIP_UPDATES, 15_000)));

export const chargerAlertes = enCache(DUREE_TEMPS_REEL_MS, async () =>
  lireFluxTempsReel(MODE_DEMO ? alertesExemple() : await telecharger(URL_ALERTES, 15_000)));
